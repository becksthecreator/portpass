import type { SectionSlug } from "@/lib/sections";

// The 16 industries PortPass lists (Adon's fixes, approved by Bex, 8 Dec
// 2026). One list for "Browse by industry", the First Look form (/apply)
// and search. Each maps to a site section where one fits, so a lead or an
// approved listing lands in the right place; the rest have no section yet.
// Words only: nothing here says a business is live in an industry.

export type Industry = { slug: string; name: string; section: SectionSlug | null };

export const INDUSTRIES: readonly Industry[] = [
  { slug: "tourism-hospitality", name: "Tourism & hospitality", section: "venues" },
  { slug: "financial-services", name: "Financial services", section: null },
  { slug: "real-estate-construction", name: "Real estate & construction", section: null },
  { slug: "food-drink", name: "Food & drink", section: null },
  { slug: "retail-brands", name: "Retail & Bahamian brands", section: "shop" },
  { slug: "health-medical", name: "Health & medical", section: null },
  { slug: "beauty-wellness", name: "Beauty & wellness", section: null },
  { slug: "sports-fitness", name: "Sports & fitness", section: "sports-fitness" },
  { slug: "education-tutoring", name: "Education & tutoring", section: null },
  { slug: "events-weddings", name: "Events & weddings", section: "weddings" },
  { slug: "tours-boats-water-sports", name: "Tours, boats & water sports", section: "tours" },
  { slug: "marine-fishing-agriculture", name: "Marine, fishing & agriculture", section: null },
  { slug: "transport-logistics", name: "Transport & logistics", section: null },
  { slug: "legal-professional", name: "Legal & professional", section: null },
  { slug: "arts-entertainment", name: "Arts & entertainment", section: "entertainment" },
  { slug: "home-trade-services", name: "Home & trade services", section: "services" },
];

export function industryBySlug(slug: string | null | undefined): Industry | null {
  return INDUSTRIES.find((industry) => industry.slug === slug) ?? null;
}
