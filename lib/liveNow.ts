// Where the home page's red "Explore live listings" button jumps (Bex,
// 11 Dec 2026): to the live businesses right under the search, or to the
// industries when none are live (or they could not be read), so the
// button always lands somewhere.
export function exploreListingsHref(liveCount: number): string {
  return liveCount > 0 ? "#live-listings" : "#chooser";
}
