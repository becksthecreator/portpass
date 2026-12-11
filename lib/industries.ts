import type { SectionSlug } from "@/lib/sections";

// The 16 industries PortPass lists (Adon's fixes, approved by Bex, 8 Dec
// 2026). One list for "Browse by industry", the First Look form (/apply)
// and search. Each maps to a site section where one fits, so a lead or an
// approved listing lands in the right place; the rest have no section yet.
// Words only: nothing here says a business is live in an industry.

// `words` are what people type in search (lib/industries.ts is searched by
// name and by these), all lower-case.
// `helper` is the short line under the name on cards and pages.
// "education" is a hidden section (migration 202610280023): its businesses
// are listed on the industry's own page until a founder shows the section.
export type Industry = { slug: string; name: string; helper: string; section: SectionSlug | "education" | null; words: readonly string[] };

export const INDUSTRIES: readonly Industry[] = [
  { slug: "tourism-hospitality", name: "Tourism & hospitality", helper: "Hotels, guest houses, villas and venues.", section: "venues", words: ["hotel", "resort", "guest house", "airbnb", "villa", "tourism", "hospitality", "venue"] },
  { slug: "financial-services", name: "Financial services", helper: "Banks, insurance, accountants and tax help.", section: null, words: ["bank", "insurance", "accounting", "accountant", "finance", "loan", "tax"] },
  { slug: "real-estate-construction", name: "Real estate & construction", helper: "Agents, rentals, builders and architects.", section: null, words: ["real estate", "realtor", "property", "rental", "construction", "builder", "contractor", "architect"] },
  { slug: "food-drink", name: "Food & drink", helper: "Restaurants, bars, cafes, bakers and caterers.", section: null, words: ["restaurant", "food", "drink", "bar", "cafe", "coffee", "bakery", "caterer", "catering", "chef"] },
  { slug: "retail-brands", name: "Retail & Bahamian brands", helper: "Shops, boutiques and Bahamian-made goods.", section: "shop", words: ["shop", "store", "boutique", "clothing", "apparel", "brand", "merch", "gift"] },
  { slug: "health-medical", name: "Health & medical", helper: "Clinics, dentists, physio and pharmacies.", section: null, words: ["doctor", "clinic", "dentist", "medical", "health", "physio", "physiotherapy", "pharmacy", "therapy"] },
  { slug: "beauty-wellness", name: "Beauty & wellness", helper: "Salons, barbers, spas, nails and massage.", section: null, words: ["salon", "barber", "hair", "nails", "spa", "massage", "makeup", "beauty", "wellness", "yoga"] },
  { slug: "sports-fitness", name: "Sports & fitness", helper: "Football, gyms, coaching and classes.", section: "sports-fitness", words: ["sport", "sports", "fitness", "gym", "football", "soccer", "swim", "swimming", "tennis", "basketball", "trainer", "coach"] },
  { slug: "education-tutoring", name: "Education & tutoring", helper: "Tutors, lessons, camps and schools.", section: "education", words: ["school", "tutor", "tutoring", "lessons", "class", "camp", "education", "music lessons"] },
  { slug: "events-weddings", name: "Events & weddings", helper: "Weddings, parties, planners and DJs.", section: "weddings", words: ["wedding", "weddings", "bride", "elopement", "vow renewal", "event", "events", "party", "planner", "dj", "photographer"] },
  { slug: "tours-boats-water-sports", name: "Tours, boats & water sports", helper: "Boat trips, snorkelling, diving and charters.", section: "tours", words: ["tour", "tours", "boat", "charter", "snorkel", "snorkeling", "diving", "fishing trip", "jet ski", "kayak", "water sports", "excursion"] },
  { slug: "marine-fishing-agriculture", name: "Marine, fishing & agriculture", helper: "Marinas, fishing, boat repair and farms.", section: null, words: ["marine", "fishing", "fisherman", "farm", "farming", "agriculture", "boat repair", "marina"] },
  { slug: "transport-logistics", name: "Transport & logistics", helper: "Taxis, car rental, shuttles and delivery.", section: null, words: ["taxi", "transport", "shuttle", "car rental", "delivery", "courier", "shipping", "logistics", "freight"] },
  { slug: "legal-professional", name: "Legal & professional services", helper: "Lawyers, notaries, consultants and design.", section: null, words: ["lawyer", "attorney", "legal", "notary", "consultant", "consulting", "marketing", "design", "professional"] },
  { slug: "arts-entertainment", name: "Arts, culture & entertainment", helper: "Galleries, music, theatre and dance.", section: "entertainment", words: ["art", "artist", "gallery", "music", "band", "entertainment", "theatre", "dance", "photo booth"] },
  { slug: "home-trade-services", name: "Home & trade services", helper: "Plumbers, electricians, cleaners and AC repair.", section: "services", words: ["plumber", "electrician", "cleaning", "cleaner", "handyman", "repair", "landscaping", "gardener", "ac repair", "painter", "pest control"] },
];

export function industryBySlug(slug: string | null | undefined): Industry | null {
  return INDUSTRIES.find((industry) => industry.slug === slug) ?? null;
}

// The industry a site section belongs to (Sports & fitness for
// sports-fitness, and so on). Null for a section no industry names.
export function industryForSection(section: string | null | undefined): Industry | null {
  return INDUSTRIES.find((industry) => industry.section !== null && industry.section === section) ?? null;
}

// Industries a search matches, by name or by the words people use
// ("wedding" finds Events & weddings). `terms` are lower-case words.
export function industriesMatching(terms: readonly string[]): Industry[] {
  if (!terms.length) return [];
  return INDUSTRIES.filter((industry) => {
    const haystack = [industry.name.toLowerCase(), ...industry.words].join(" | ");
    return terms.every((term) => haystack.includes(term));
  });
}
