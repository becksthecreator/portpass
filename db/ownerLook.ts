import { ownerLookOf, type OwnerTheme } from "@/lib/ownerTheme";
import { getSupabaseAdmin } from "./supabase";

// Reads only what the owner screens' look needs (lib/ownerTheme.ts): the
// slug, the layout, the brand colour and the theme colours. Nothing private. A failed
// read gives PortPass's own look, never an error page.

const LOOK_COLUMNS = "slug,identity_layout,brand_color,theme";

type LookRow = { slug: string | null; identity_layout: string | null; brand_color: string | null; theme: unknown };
const toLook = (row: LookRow | null | undefined) => ownerLookOf(row ? { slug: row.slug, identityLayout: row.identity_layout, brandColor: row.brand_color, theme: row.theme } : null);

export async function getOwnerLookBySlug(slug: string): Promise<OwnerTheme | null> {
  try {
    const { data } = await getSupabaseAdmin().from("organizations").select(LOOK_COLUMNS).eq("slug", slug).maybeSingle();
    return toLook(data as LookRow | null);
  } catch {
    return null;
  }
}

// A person's account takes a business's look only when they own exactly
// one business and it has its own look: their account then reads as part
// of it. Anyone with more than one business, or none, keeps PortPass's.
export async function getAccountLook(userId: string): Promise<OwnerTheme | null> {
  try {
    const db = getSupabaseAdmin();
    const { data: owned } = await db.from("organization_members").select("organization_id").eq("user_id", userId).eq("role", "org_owner");
    if (!owned || owned.length !== 1) return null;
    const { data } = await db.from("organizations").select(LOOK_COLUMNS).eq("id", owned[0].organization_id).maybeSingle();
    return toLook(data as LookRow | null);
  } catch {
    return null;
  }
}
