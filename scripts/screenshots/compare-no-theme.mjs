// HQ's proof that the owner look moves nothing for a business with no
// theme: compares each ./no-theme/<screen>-main-<width>.png with its
// -branch- twin pixel by pixel (in a blank Chromium page, no network) and
// fails if any screen differs. Writes ./no-theme/compare.txt.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const DIR = "no-theme";
const mains = readdirSync(DIR).filter((file) => /-main-\d+\.png$/.test(file)).sort();
if (!mains.length) throw new Error("No main screenshots to compare.");

const browser = await chromium.launch();
const page = await browser.newPage();
const lines = [];
let differs = 0;
for (const main of mains) {
  const branch = main.replace("-main-", "-branch-");
  let result;
  try {
    const a = `data:image/png;base64,${readFileSync(`${DIR}/${main}`).toString("base64")}`;
    const b = `data:image/png;base64,${readFileSync(`${DIR}/${branch}`).toString("base64")}`;
    result = await page.evaluate(async ([srcA, srcB]) => {
      const load = (src) => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = src; });
      const [ia, ib] = await Promise.all([load(srcA), load(srcB)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return { same: false, why: `size ${ia.width}x${ia.height} vs ${ib.width}x${ib.height}` };
      const pixels = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
      const da = pixels(ia), db = pixels(ib);
      let changed = 0;
      for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) changed++;
      return { same: changed === 0, why: `${changed} of ${da.length / 4} pixels differ` };
    }, [a, b]);
  } catch (error) {
    result = { same: false, why: `could not compare: ${error instanceof Error ? error.message : error}` };
  }
  if (!result.same) differs++;
  lines.push(`${result.same ? "SAME" : "DIFFERS"}  ${main.replace("-main", "")}  ${result.why}`);
}
await browser.close();
const report = `${lines.join("\n")}\n${differs ? `${differs} screen(s) differ` : `all ${mains.length} screens identical on main and on this branch`}\n`;
writeFileSync(`${DIR}/compare.txt`, report);
console.log(report);
if (differs) process.exitCode = 1;
