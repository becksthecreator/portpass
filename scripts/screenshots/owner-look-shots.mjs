// Shared by the owner-look screenshot scripts (capture-owner-theme.mjs,
// capture-futprep-look.mjs): waits and shots that don't depend on timing.

// Fonts loaded, every shown image decoded, and the header's shown logo (a
// <picture>: mark under 520px, full logo above) the right one for the width.
// Waits on state, not time.
export async function settle(page) {
  await page.waitForFunction(async () => {
    await document.fonts.ready;
    const shown = [...document.images].filter((img) => img.getClientRects().length > 0);
    await Promise.all(shown.map((img) => img.decode().catch(() => {})));
    const logo = shown.find((img) => img.closest(".site-shell-brand"));
    return shown.every((img) => img.complete) && (!logo || (window.innerWidth <= 519) === logo.currentSrc.includes("mark"));
  }, null, { timeout: 15_000, polling: 250 });
}

// A whole-page shot without Playwright's fullPage capture: in one run in
// three, that capture repainted the header with the phone logo at 1440
// (3,177 pixels on the business home) after the page had settled with the
// full one. Instead the viewport is made as tall as the page, the page is
// settled again at that size, and a plain shot is taken; then the viewport
// goes back.
// With a selector, the shot is clipped to that element's box, measured at
// the shot's own size, in whole device pixels inside the box (the themed
// page ends at the footer, so a rounded-up clip would be cut short there and
// not on the plain page).
export async function shoot(page, path, selector) {
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
  await page.setViewportSize({ width: viewport.width, height: Math.max(height, viewport.height) });
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  const clip = selector
    ? await page.evaluate((sel) => {
        const rect = document.querySelector(sel).getBoundingClientRect();
        const dpr = window.devicePixelRatio;
        const top = Math.ceil(rect.top * dpr) / dpr;
        return { x: rect.left, y: top, width: Math.floor(rect.width), height: Math.floor((rect.bottom - top) * dpr) / dpr };
      }, selector)
    : undefined;
  await page.screenshot({ path, ...(clip ? { clip } : {}) });
  await page.setViewportSize(viewport);
}

// PortPass's own chrome (header, footer, the Futprep staff bar) shot alone,
// so a look can be compared before and after pixel by pixel
// (compare-no-theme.mjs <dir> <a> <b>). The themed page's content is a
// different height, so the footer would start at a different (part-)pixel
// and anti-alias differently: for these shots only, everything else on the
// page is hidden, so the chrome sits at the same place in both looks, still
// inside the themed page. Last thing on a screen; the next one reloads.
// Files: <dir>/<name>-<region>-<label>.png, region from the class name.
export async function shootChrome(page, dir, label, name, selectors) {
  const present = await page.evaluate((sels) => {
    const found = sels.filter((sel) => document.querySelector(sel));
    const keep = found.map((sel) => document.querySelector(sel));
    const parent = keep[0]?.parentElement;
    if (parent) for (const el of parent.children) if (!keep.includes(el)) el.style.display = "none";
    window.scrollTo(0, 0);
    return found;
  }, selectors);
  if (present.length !== selectors.length) throw new Error(`${name}: missing ${selectors.filter((sel) => !present.includes(sel)).join(", ")}`);
  for (const sel of selectors) {
    const region = sel.replace(/^\.(site-shell-|staff-workspace-)?/, "");
    await shoot(page, `${dir}/${name}-${region}-${label}.png`, sel);
  }
}
