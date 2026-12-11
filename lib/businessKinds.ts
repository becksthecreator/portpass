import { INDUSTRIES } from "@/lib/industries";
import { isSectionSlug, type SectionSlug } from "@/lib/sections";

// The industry of a business asking for a First Look (/apply). The choices
// are the 16 industries (lib/industries.ts, 8 Dec 2026), then "My industry
// isn't listed" with a few words. Each maps to a section where one fits (so
// a lead and an approved listing land in the right place); the rest have no
// section and are kept in words, in applications.activity_type.

export type BusinessKind = { value: string; label: string; section: SectionSlug | null };

export const OTHER_KIND = "other";
export const OTHER_MAX = 60;

export const BUSINESS_KINDS: readonly BusinessKind[] = [
  // A hidden section (Education & Tutoring) is not a section an applicant is
  // filed under: that stays a founder's choice when the listing is made.
  ...INDUSTRIES.map((industry) => ({ value: industry.slug, label: industry.name, section: industry.section && isSectionSlug(industry.section) ? industry.section : null })),
  { value: OTHER_KIND, label: "My industry isn't listed", section: null },
];

// The answers the form offered before 8 Dec, so a page opened before the
// change still sends a valid answer.
const OLD_KINDS: Record<string, string> = {
  venue: "tourism-hospitality",
  "salon-beauty": "beauty-wellness",
  wellness: "beauty-wellness",
  tours: "tours-boats-water-sports",
  schools: "education-tutoring",
  entertainment: "arts-entertainment",
  shop: "retail-brands",
  services: "home-trade-services",
};

// The industry for an old link that names a section (?section=venues).
export function kindForSection(section: string | null | undefined): string {
  return BUSINESS_KINDS.find((kind) => kind.section !== null && kind.section === section)?.value ?? "";
}

export type ResolvedKind = { ok: true; section: SectionSlug | null; activityType: string } | { ok: false; error: string };

// The form's answer, checked. "My industry isn't listed" needs a few words;
// anything not on the list is refused. A request from an older page that
// sends an old kind, or only a known section, still works.
export function resolveBusinessKind(kindRaw: string, otherRaw: string, legacySection = ""): ResolvedKind {
  const kind = BUSINESS_KINDS.find((entry) => entry.value === (OLD_KINDS[kindRaw] ?? kindRaw));
  if (!kind) {
    if (!kindRaw && legacySection && isSectionSlug(legacySection)) {
      const fromSection = BUSINESS_KINDS.find((entry) => entry.section === legacySection);
      return { ok: true, section: legacySection, activityType: fromSection?.label ?? legacySection };
    }
    return { ok: false, error: "Choose your industry." };
  }
  if (kind.value === OTHER_KIND) {
    const other = otherRaw.replace(/\s+/g, " ").trim().slice(0, OTHER_MAX);
    if (other.length < 2) return { ok: false, error: "Tell us your industry, in a few words." };
    return { ok: true, section: null, activityType: `Other: ${other}` };
  }
  return { ok: true, section: kind.section, activityType: kind.label };
}
