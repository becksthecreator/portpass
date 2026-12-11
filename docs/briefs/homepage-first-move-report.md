# Home page: the first move — report

Bex said yes on 11 Dec 2026, via HQ, and set the layout the same day. Draft until Bex has reviewed the preview and Security clears. It merges after #353, #306 and #348.

## What changes on portpassbahamas.com/

1. **The red hero button** says **"Explore live listings"**. It jumps down the page to the live businesses, with an in-page anchor, not to another page. The scroll glides; under reduced motion it is instant. If nothing is live, or the live businesses can't be read, it jumps to the industries instead.
2. **The live listings sit right under the search.** These are the existing "Open now" cards (and the carousel, from four businesses up). They moved from below the hero into it: under the words on a phone, across the foot of the hero on a desktop. They come from the same read as before, `listOpenNowBusinesses`: listed businesses, plus a live one on its own domain, never the demo. So a business appears when it goes live, and an unpublished one never shows. Nothing is hard-coded.
3. **"Add PortPass to your phone"** is no longer the main button. It has its own block lower on the page, above "For business", linking to `/app`. There is also a link to it in the footer on every page.
4. **Industries:** the ones with a live business come first with "Open now", as before. The others say **"Coming soon"** and are muted. Each still opens its own page, since every industry has one. If the live counts can't be read, no industry is called "Coming soon".

## Files

- `app/_components/FrontDoor.tsx`, `app/_components/front-door.css`: the button, the listings slot, the grid areas, the smooth jump and the install block's styles.
- `app/page.tsx`: the live listings passed into the hero; the install block.
- `app/_components/SectionGrid.tsx`, `app/globals.css`: "Coming soon" and the muted card.
- `app/_components/SiteFooter.tsx`: the `/app` link.
- `lib/liveNow.ts` and `lib/liveNow.test.ts` (new): where the button jumps.
- `scripts/motion/check.mjs`: the Squish checks follow the new button, and its press now lands on the anchor.
- `scripts/screenshots/capture.mjs`: four new shots, `home-first-move-{hero,industries}-{375,1440}`.
- `docs/ops/STATE.md` and this report.

No migration. No env var. No new data read: the hero uses the home page's existing reads.

## Tests

- `npx tsc --noEmit` is clean.
- New unit tests for where the button jumps.
- Screens: before shots are from the live site; after shots come from the Staff screenshots run (TEST data) and the Vercel preview.
