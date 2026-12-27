import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";

// Every organization currently in the directory predates a clean
// slug-matches-route convention (BWS's summary page isn't at
// /weddings/bahamas-weddings) -- this maps the known exceptions and falls
// back to the convention a future business can actually follow.
//
// Futprep's card opens its PortPass page again (8 Dec 2026,
// lib/futprepOffSite.ts); its slug is "futprep", its page futprep-athletics.
const ROUTE_OVERRIDES: Record<string, string> = {
  futprep: FUTPREP_PORTPASS_PAGE,
  "bahamas-weddings": "/weddings/bahamas-weddings-by-the-sea",
};

export function directoryHref(slug: string, category: string | null): string {
  return ROUTE_OVERRIDES[slug] ?? (category ? `/${category}/${slug}` : `/${slug}`);
}

// The generic /{section}/{slug} page of a business that has its own page
// elsewhere (Futprep, Bahamas Weddings By The Sea) sends people to that
// page, so one business never has two addresses: where to send them, or
// null when the generic page is its page.
export function ownPageElsewhere(slug: string, category: string | null, path: string): string | null {
  const href = directoryHref(slug, category);
  return href === path ? null : href;
}
