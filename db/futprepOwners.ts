import type { OwnerProgramPlace } from "@/lib/futprepOwners";
import { futprepOrganizationId } from "./programs";
import { getSupabaseAdmin, throwIfSupabaseError } from "./supabase";

// Which of Futprep's places each programme runs at, for the Owners page
// (lib/futprepOwners.ts). Read-only: programs.location_id -> locations.name.
export async function listFutprepProgramPlaces(): Promise<OwnerProgramPlace[]> {
  const db = getSupabaseAdmin();
  const orgId = await futprepOrganizationId();
  const [{ data: programs, error }, { data: places, error: placeError }] = await Promise.all([
    db.from("programs").select("slug,location_id").eq("organization_id", orgId),
    db.from("locations").select("id,name").eq("organization_id", orgId),
  ]);
  throwIfSupabaseError(error, "Could not load Futprep programmes");
  throwIfSupabaseError(placeError, "Could not load Futprep places");
  const nameOf = new Map((places ?? []).map((p: { id: number; name: string }) => [Number(p.id), p.name]));
  return (programs ?? []).map((p: { slug: string; location_id: number | null }) => {
    const locationId = p.location_id === null ? null : Number(p.location_id);
    return { slug: p.slug, locationId, locationName: locationId === null ? null : nameOf.get(locationId) ?? null };
  });
}
