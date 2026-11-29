import "server-only";
import { randomBytes } from "node:crypto";
import type { ProcessedImage } from "@/lib/imageProcess";
import { bookingPhotoPath, PHOTO_LINK_SECONDS, PHOTO_MAX_AGE_DAYS, PHOTO_RETENTION_DAYS, REQUEST_PHOTOS_BUCKET } from "@/lib/bookings/quote";
import { getSupabaseAdmin, throwIfSupabaseError } from "./supabase";

// The photos a customer adds to a booking request (29 Nov 2026). They're
// kept in the private request-photos bucket (no public read, no policy for
// any browser role) and shown only through signed links that work for 10
// minutes: to the business's team on its Bookings screen, and to the
// customer on their own request page. Callers have already decided who is
// asking: the business's routes pass an organization id its guard checked,
// the customer's route passes the request its token found.

type Row = Record<string, unknown>;

export type BookingPhoto = { id: number; url: string; width: number; height: number };

const bucket = () => getSupabaseAdmin().storage.from(REQUEST_PHOTOS_BUCKET);

// Stores one photo (already re-made by lib/imageProcess.ts) and records it.
// The database refuses a sixth photo, a photo on a request that has been
// answered, or one filed under another request's folder; the file is then
// removed again, so nothing is left behind.
export async function addBookingPhoto(booking: { id: number; organizationId: number }, image: ProcessedImage): Promise<{ id: number }> {
  if (image.mime !== "image/jpeg") throw new Error("BOOKING_PHOTO_NOT_JPEG");
  const path = bookingPhotoPath(booking.organizationId, booking.id, randomBytes(16).toString("hex"));
  const { error: uploadError } = await bucket().upload(path, image.bytes, { contentType: "image/jpeg", upsert: false });
  if (uploadError) throw new Error(`BOOKING_PHOTO_SAVE_FAILED: ${uploadError.message.slice(0, 80)}`);
  const { data, error } = await getSupabaseAdmin()
    .from("booking_request_photos")
    .insert({ booking_request_id: booking.id, organization_id: booking.organizationId, storage_path: path, width: image.width, height: image.height, bytes: image.bytes.length })
    .select("id")
    .single();
  if (error || !data) {
    await bucket().remove([path]).catch(() => undefined);
    const message = error?.message ?? "";
    for (const code of ["BOOKING_PHOTOS_FULL", "BOOKING_PHOTO_CLOSED", "BOOKING_PHOTO_CHILD", "BOOKING_PHOTO_WRONG_REQUEST"]) if (message.includes(code)) throw new Error(code);
    throw new Error("BOOKING_PHOTO_SAVE_FAILED");
  }
  return { id: Number(data.id) };
}

export async function countBookingPhotos(bookingId: number): Promise<number> {
  const { count, error } = await getSupabaseAdmin().from("booking_request_photos").select("id", { count: "exact", head: true }).eq("booking_request_id", bookingId);
  throwIfSupabaseError(error, "Could not count the request's photos");
  return count ?? 0;
}

// The photos on a set of one business's requests, by request id, each with
// a signed link. Scoped by the business as well as by the requests.
export async function listBookingPhotos(organizationId: number, bookingIds: number[]): Promise<Map<number, BookingPhoto[]>> {
  const found = new Map<number, BookingPhoto[]>();
  const ids = [...new Set(bookingIds)];
  if (ids.length === 0) return found;
  const { data, error } = await getSupabaseAdmin()
    .from("booking_request_photos")
    .select("id,booking_request_id,storage_path,width,height")
    .eq("organization_id", organizationId)
    .in("booking_request_id", ids)
    .order("id", { ascending: true });
  throwIfSupabaseError(error, "Could not load the requests' photos");
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) return found;
  const { data: signed, error: signError } = await bucket().createSignedUrls(rows.map((row) => String(row.storage_path)), PHOTO_LINK_SECONDS);
  if (signError) throw new Error(`Could not sign the photo links: ${signError.message.slice(0, 80)}`);
  const urlFor = new Map((signed ?? []).filter((s) => s.signedUrl && !s.error).map((s) => [s.path, s.signedUrl]));
  for (const row of rows) {
    const url = urlFor.get(String(row.storage_path));
    if (!url) continue;
    const bookingId = Number(row.booking_request_id);
    const list = found.get(bookingId) ?? [];
    list.push({ id: Number(row.id), url, width: Number(row.width), height: Number(row.height) });
    found.set(bookingId, list);
  }
  return found;
}

// The daily job: photos of requests done, declined or cancelled more than
// 90 days ago are removed, files first, then their rows. A request's
// updated_at is when it was closed (nothing changes a closed request but
// re-opening it, which makes it new again).
export async function pruneBookingPhotos(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - PHOTO_RETENTION_DAYS * 86_400_000).toISOString();
  const db = getSupabaseAdmin();
  const { data: photos, error: photoError } = await db
    .from("booking_request_photos")
    .select("id,storage_path,booking_requests!inner(status,updated_at)")
    .in("booking_requests.status", ["done", "declined", "cancelled"])
    .lt("booking_requests.updated_at", cutoff)
    .limit(500);
  throwIfSupabaseError(photoError, "Could not list old request photos");
  // The backstop: any photo 180 days after upload, whatever its request's
  // state (a request left new or confirmed for good still loses them).
  const backstop = new Date(now.getTime() - PHOTO_MAX_AGE_DAYS * 86_400_000).toISOString();
  const { data: aged, error: agedError } = await db.from("booking_request_photos").select("id,storage_path").lt("created_at", backstop).limit(500);
  throwIfSupabaseError(agedError, "Could not list aged request photos");
  const byId = new Map<number, Row>();
  for (const row of [...((photos ?? []) as Row[]), ...((aged ?? []) as Row[])]) byId.set(Number(row.id), row);
  const rows = [...byId.values()];
  if (rows.length === 0) return 0;
  const { error: removeError } = await bucket().remove(rows.map((row) => String(row.storage_path)));
  if (removeError) throw new Error(`Could not remove old request photos: ${removeError.message.slice(0, 80)}`);
  const { error: deleteError } = await db.from("booking_request_photos").delete().in("id", rows.map((row) => Number(row.id)));
  throwIfSupabaseError(deleteError, "Could not delete old request photo rows");
  return rows.length;
}
