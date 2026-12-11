// /futprep/register keeps its address and tab title on the class being
// registered for (HQ for Bex, 11 Dec 2026): picking Kickers after a link to
// Lil Kickers used to leave both on Lil Kickers. The page swaps them in
// place (history.replaceState, no reload); the title matches the one the
// server gives the same address (app/futprep/register/page.tsx).

export type RegisterOffer = { slug: string; termId: number; name: string; termName: string };

// The same address with ?program and ?term on this class; every other
// value (the flow, a join link, attribution) is kept.
export function registerHrefFor(currentHref: string, offer: RegisterOffer): string {
  const url = new URL(currentHref);
  url.searchParams.set("program", offer.slug);
  url.searchParams.set("term", String(offer.termId));
  return `${url.pathname}${url.search}${url.hash}`;
}

export function registerTitleFor(offer: RegisterOffer): string {
  return `Register | ${offer.name} · ${offer.termName}`;
}

// The class name in the page header: the class on the address, or the
// business's name when the address names none we know.
export function registerBrandName(programSlug: string | null, names: Readonly<Record<string, string>>, fallback: string): string {
  return (programSlug && names[programSlug]) || fallback;
}

// Swap the address and title in place, only when they differ, and only on
// /futprep/register itself (the same form also runs on a return link and
// the taster page, whose addresses stay as they are). Returns whether the
// address changed.
export const REGISTER_PATH = "/futprep/register";
export function showProgramInAddress(offer: RegisterOffer): boolean {
  if (typeof window === "undefined" || window.location.pathname !== REGISTER_PATH) return false;
  const next = registerHrefFor(window.location.href, offer);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const title = registerTitleFor(offer);
  if (document.title !== title) document.title = title;
  if (next === current) return false;
  // null, as Next's docs show: Next then syncs useSearchParams (the header's
  // class name) with the new address. Passing Next's own state would read
  // as Next's internal call and skip that.
  window.history.replaceState(null, "", next);
  return true;
}
