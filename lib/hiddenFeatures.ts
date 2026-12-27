import type { Metadata } from "next";

// Features that are built but switched off on the public site (Bex, Dec
// 2026). The code stays so each can come back: set its flag to true and it
// is in the menus, the home page and the sitemap again, and its pages answer.
// While a flag is false:
//   - nothing links to the feature (menus, home page, sitemap, PWA shortcuts);
//   - its public pages answer 404 (notFound()) and carry noindex, so an old
//     link or a bookmark lands on the normal "not found" page, not a half-on
//     feature;
//   - the business and admin screens still open for whoever has the address,
//     but no menu points at them.
export const SHOP_PUBLIC = false;
export const MEMBER_PASS = false;
export const PERKS = false;

// For a hidden page's `metadata`: noindex while its flag is off.
export function hiddenRobots(on: boolean): Metadata["robots"] {
  return on ? undefined : { index: false, follow: false };
}
