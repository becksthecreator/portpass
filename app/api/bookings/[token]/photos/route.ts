// @public-route: the customer's own link is what proves who they are.
import { NextResponse } from "next/server";
import { addBookingPhoto, countBookingPhotos } from "@/db/bookingPhotos";
import { getBookingByToken, isBookingToken } from "@/db/bookingRequests";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { BOOKING_PHOTO_UPLOAD_BYTES, canAddPhotos, MAX_BOOKING_PHOTOS } from "@/lib/bookings/quote";
import { CUSTOMER_MAX_PIXELS, processUpload } from "@/lib/imageProcess";

// A customer adds a photo of the job to their booking request (29 Nov
// 2026): one photo per call, up to 5, while the business hasn't answered.
// Every photo is re-made on the server before it is stored (a JPEG of at
// most 2048 px, with where and when it was taken stripped out) and kept in
// a private bucket. Never on a request for an offering for under-18s.

type Ctx = { params: Promise<{ token: string }> };

// Five photos and a few retries, per network address and link; and a cap
// per address alone, so trying other links (or guessing them) doesn't get
// round it. In memory, per server instance.
const limited = createRateLimiter(12, 10 * 60_000);
const perAddress = createRateLimiter(20, 10 * 60_000);

const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const ip = clientIp(request);
  if (perAddress(ip)) return refuse("Too many photos in a short time. Wait a few minutes and try again.", 429);
  if (!isBookingToken(token)) return refuse("This link isn't valid.", 404);
  if (limited(`${ip}|${token}`)) return refuse("Too many photos in a short time. Wait a few minutes and try again.", 429);

  const booking = await getBookingByToken(token).catch(() => null);
  if (!booking) return refuse("This link isn't valid.", 404);
  if (booking.guardianConfirmed) return refuse("Photos can't be added to this request.", 403);
  const count = await countBookingPhotos(booking.id).catch(() => MAX_BOOKING_PHOTOS);
  if (!canAddPhotos({ status: booking.status, forChildren: booking.guardianConfirmed, photoCount: count, quoteSent: booking.quote !== null })) {
    return refuse(count >= MAX_BOOKING_PHOTOS ? `You can add up to ${MAX_BOOKING_PHOTOS} photos.` : "This request has been answered, so photos can't be added now.", 409);
  }

  // The size is known before the body is read; an upload that doesn't say
  // how big it is isn't read at all.
  const length = Number(request.headers.get("content-length") ?? "");
  if (!Number.isFinite(length) || length <= 0) return refuse("Choose a photo.", 411);
  if (length > BOOKING_PHOTO_UPLOAD_BYTES + 64_000) return refuse("That photo is too big. Choose a smaller one.", 413);

  const form = await request.formData().catch(() => null);
  const file = form?.get("photo");
  if (!(file instanceof File) || file.size === 0) return refuse("Choose a photo.");
  if (file.size > BOOKING_PHOTO_UPLOAD_BYTES) return refuse("That photo is too big. Choose a smaller one.", 413);

  let image;
  try {
    image = await processUpload(Buffer.from(await file.arrayBuffer()), "photo", { maxPixels: CUSTOMER_MAX_PIXELS });
  } catch {
    return refuse("That photo couldn't be read. Try another one.");
  }
  if (!image) return refuse("Choose a photo (JPEG, PNG, WebP or iPhone HEIC).");

  try {
    await addBookingPhoto(booking, image);
    return NextResponse.json({ count: count + 1 }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "BOOKING_PHOTOS_FULL") return refuse(`You can add up to ${MAX_BOOKING_PHOTOS} photos.`, 409);
    if (code === "BOOKING_PHOTO_CLOSED") return refuse("This request has been answered, so photos can't be added now.", 409);
    console.error("booking photo", code.slice(0, 80));
    return refuse("We couldn't save that photo. Try again.", 500);
  }
}
