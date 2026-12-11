# Futprep's page: the photo strip under the coaches

12 Dec 2026. Bex, via HQ: "fix whats broken". This is a small PR straight off main, so it doesn't wait for #346.

## What was broken (live)

After Bex uploaded new photos (gallery ids 19–22), the strip of photos under "Meet the Futprep coaches" overlapped "Save your child's place":
* at 1440 its photos were 480px tall and covered the heading;
* at 375 they were 250px tall in a 2+1 grid.

The hero photo could also show up again lower down the page.

## Why

* The strip had a fixed height (260px), but its grid row took its height from each photo's own shape.
* The new uploads are portrait, so each loaded photo stretched the row far past 260px. Nothing clipped it, so it spilled into the band below.
* The strip took the gallery from the second photo on, without checking which one was the hero.

## The fix

* **Strip CSS:**
  * each row has a fixed height: 260px at 1440; 160px at 375, two photos per row, with an odd last photo across both;
  * each photo is cropped to its cell (`object-fit: cover`, `min-height: 0`), and the strip hides anything outside it;
  * one column per photo, so there's no empty column, and a black background while photos load.
* **Which photo goes where** (`pagePhotos` in `lib/futprepMatchday.ts`):
  * the hero is never used again;
  * the next gallery photo sits beside the coaches;
  * the strip takes at most four after that, so no photo shows twice.
* **With today's live gallery** (hero 19, then 20–22): photo 20 sits beside the coaches, and the strip shows 21 and 22 in two columns.

## Tests

* **`lib/futprepMatchday.test.ts`:**
  * the hero never repeats;
  * the coaches photo is the first other photo;
  * the strip is capped at four;
  * it copes with one photo, no hero, and duplicates.
* **Browser measurements:** I took the page's own CSS and measured 1, 2, 3 and 4 strip photos, portrait (1080×1920) and landscape (1920×1080), at 1440 and 375.
  * New CSS: every photo stays inside the strip (0px into the next band), and there's no sideways scroll.
  * Old CSS, three portrait photos: 380px into the band at 1440, 347px at 375. That is the live bug.
* **The screenshot fixture:** it seeds eight consent-confirmed TEST gallery photos, with the hero in the middle. They are adult wedding photos from `public/`, never a child, on the throwaway database only.
  * Two new shots, `futprep-matchday-strip-375` and `futprep-matchday-strip-1440`.
  * Each shot fails if a photo hasn't loaded, if the hero is in the strip, if there are more than four photos, or if a photo reaches outside the strip.
* `npx tsc --noEmit` is clean.

## Not changed

* The consent gate (`withPhotoConsent`) is untouched: the page still only gets consent-confirmed photos.
* No data, routes or migrations. Env vars: none.
