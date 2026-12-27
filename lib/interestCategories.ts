import { INDUSTRIES } from "@/lib/industries";

// Shared by the client-side InterestForm and the server route/db layer, so
// it must stay free of server-only imports. The database check constraint
// on interest_submissions.category mirrors this list exactly (latest:
// supabase/migrations/202610280021_interest_industries.sql) -- add to both
// together.
const SECTION_CATEGORIES = [
  "venues",
  "events",
  "entertainment",
  "djs",
  "sound-equipment",
  "party-rentals",
  "photo-booths",
  "sports-fitness",
  "weddings",
  "tours",
  "services",
  "photography",
  "phone-tech-repair",
  "shop",
  "apparel-merch",
] as const;

// "Your industry isn't listed? Tell us" (8 Dec 2026): the industry is in
// the note.
export const NOT_LISTED_CATEGORY = "industry-not-listed";

// The 16 industries (lib/industries.ts) are categories too, so a "Be the
// first" form on an industry's page is filed under that industry.
export const INTEREST_CATEGORIES: readonly string[] = [...new Set([...SECTION_CATEGORIES, ...INDUSTRIES.map((industry) => industry.slug), NOT_LISTED_CATEGORY])];

// Checked at run time (isInterestCategory) and by the database.
export type InterestCategory = string;

export function isInterestCategory(value: string): value is InterestCategory {
  return (INTEREST_CATEGORIES as readonly string[]).includes(value);
}
