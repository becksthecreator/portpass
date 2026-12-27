# Adon's fixes, fix 3 part 2: Bahamas Weddings By The Sea's PortPass page

Bex's policy (8 Dec 2026, via HQ): every business on PortPass has its own PortPass page; its own website is separate, and traffic is pushed to PortPass. The uncommitted BWS edits in the shared checkout turned out to be stale copies of #270, #273 and #283 (the BWS session checked), so this builds the whole part from main, undoing #283's redirects and domain canonical.

## What changed

* `next.config.ts`: the three 301s on portpassbahamas.com (`/weddings`, `/weddings/bahamas-weddings-by-the-sea`, `/weddings/:path*` → bahamasweddingsbythesea.com) are removed. `/weddings/bahamas-weddings-by-the-sea` is its PortPass page again. On their own domain nothing changes: its `/weddings` pages still go to its `/`, and the old `/sites/bahamas-weddings` duplicate still redirects.
* Canonical: each page names itself. The PortPass page (`app/weddings/bahamas-weddings-by-the-sea/page.tsx`) is canonical to `https://portpassbahamas.com/weddings/bahamas-weddings-by-the-sea` (Open Graph URL too); their domain's page (`app/sites/[slug]`) already names `https://bahamasweddingsbythesea.com`.
* "Book on PortPass": on their own domain the page's main action, and its sticky phone button, is now "Book on PortPass →", to the PortPass page. On PortPass it stays "See prices & get started".
* Cards: home "Open now" and the carousel open a business's PortPass page even when it has its own domain (only BWS today).
* `robots.ts`: `/weddings/admin` and `/weddings/staff` are now kept out of portpassbahamas.com's robots.txt too, since they answer there again (they were already behind their own sign-in).

## Browsers that cached the old 301s: recommendation

Keep the old path, `/weddings/bahamas-weddings-by-the-sea`, and accept that a browser which followed the 301 since 23 Nov lands on bahamasweddingsbythesea.com until its cache clears.

* Who it touches: only people who opened that PortPass address in the last two weeks, on the same browser. Everyone else, and every search engine on its next crawl, gets the PortPass page.
* Where they land: BWS's own site, whose main button is now "Book on PortPass", so they are one tap from the PortPass page.
* A new URL would mean a new address in every link, breadcrumb and guide that already uses the old one (and the old one would still be cached), for a two-week, self-healing problem.

## Checks

* Migrations: none. Env vars: none.
* `npx tsc --noEmit`: clean. Unit tests pass apart from the known `repoFiles.static` timeout (passes alone).
* Screens: the existing BWS page on both hosts; on their domain only the main button's words and link change. Preview link in the PR.
