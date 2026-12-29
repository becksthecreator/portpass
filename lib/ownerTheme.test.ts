import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AA, contrast, WHITE } from "@/lib/businessTheme";
import { FUTPREP_PAGE_COLOURS, futprepOwnerTheme, mix, ownerLookOf, ownerTheme, ownerThemeVars, type OwnerTheme } from "./ownerTheme";

const TYRA = { background: "#3D0B5C", accent: "#F7A3A0", accentDark: "#B03A48", paper: "#FAF4EE", headline: "BGCSE Biology *Mastery*" };

function readsEverywhere(t: OwnerTheme) {
  for (const ground of [t.bg, t.surface]) {
    expect(contrast(t.text, ground)).toBeGreaterThanOrEqual(AA);
    expect(contrast(t.muted, ground)).toBeGreaterThanOrEqual(AA);
    expect(contrast(t.link, ground)).toBeGreaterThanOrEqual(AA);
  }
  // Primary buttons are white text on the button colour.
  expect(contrast(WHITE, t.signal)).toBeGreaterThanOrEqual(AA);
  expect(contrast(WHITE, t.signalHover)).toBeGreaterThanOrEqual(AA);
  // A chip: the ground's colour on the link colour.
  expect(contrast(t.bg, t.link)).toBeGreaterThanOrEqual(AA);
}

describe("the owner screens in a business's own look", () => {
  it("uses Tyra's purple ground, pink highlight and brand-purple buttons", () => {
    const t = ownerLookOf({ identityLayout: "classes", brandColor: "#62078A", theme: TYRA })!;
    expect(t).toMatchObject({ bg: "#3D0B5C", link: "#F7A3A0", signal: "#62078A" });
    readsEverywhere(t);
  });

  it("reads at AA from any brand colour and theme a classes business might have", () => {
    for (const brand of ["#62078A", "#E4FB3E", "#2463AE", "#D6336C", "#FFFFFF", null]) {
      for (const theme of [{}, TYRA, { background: "#101010", accent: "#202020" }, { background: "#1B4332", accent: "#FFD166" }]) {
        const t = ownerLookOf({ identityLayout: "classes", brandColor: brand, theme });
        if (t) readsEverywhere(t);
      }
    }
  });

  it("leaves every other business in PortPass's look", () => {
    for (const layout of [null, "overlay", "split", "Classes", ""]) expect(ownerLookOf({ identityLayout: layout, brandColor: "#62078A", theme: TYRA })).toBeNull();
    expect(ownerLookOf(null)).toBeNull();
    // A theme background without the classes layout is not enough.
    expect(ownerLookOf({ identityLayout: null, brandColor: "#0D1B3D", theme: { background: "#0D1B3D", accent: "#F28AB2" } })).toBeNull();
    expect(ownerLookOf({ slug: "futprep-copy", identityLayout: null, brandColor: "#FF4A86", theme: { background: "#0F1B2D" } })).toBeNull();
  });

  it("gives Futprep the colours of its own page, whatever its row holds", () => {
    const page = readFileSync("app/sports-fitness/futprep-athletics/futprep-matchday.css", "utf8").toUpperCase();
    for (const colour of Object.values(FUTPREP_PAGE_COLOURS)) expect(page).toContain(colour.toUpperCase());
    const t = ownerLookOf({ slug: "futprep", identityLayout: null, brandColor: "#FF4A86", theme: { background: "#0F1B2D" } })!;
    expect(t).toEqual(futprepOwnerTheme());
    expect(t).toMatchObject({ bg: "#121212", text: "#F2EFEA", link: "#F06A9A", signal: "#D6336C", signalHover: "#B81F55" });
    readsEverywhere(t);
  });

  it("never draws the owner screens on a light ground", () => {
    const t = ownerLookOf({ identityLayout: "classes", brandColor: "#62078A", theme: { background: "#F7F4EF" } });
    if (t) {
      expect(contrast(WHITE, t.bg)).toBeGreaterThanOrEqual(AA);
      readsEverywhere(t);
    }
  });

  it("mixes colours as expected", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix("#3D0B5C", "#3D0B5C", 0.3)).toBe("#3D0B5C");
  });

  it("sets every token the stylesheet reads, and the stylesheet touches nothing outside .owner-theme", () => {
    const vars = ownerThemeVars(ownerTheme("#62078A", TYRA));
    const css = readFileSync("app/business/owner-theme.css", "utf8");
    // Heading spacing is set only by a look that has its own (Futprep); the
    // classes layout leaves it out and keeps the spacing it always had.
    const optional = ["--ot-heading-tracking", "--ot-heading-words", "--ot-section-heading-size", "--ot-section-heading-tracking"];
    for (const used of new Set(css.match(/--ot-[a-z-]+/g))) {
      if (optional.includes(used)) expect(Object.keys(ownerThemeVars(futprepOwnerTheme()))).toContain(used);
      else expect(Object.keys(vars)).toContain(used);
    }
    for (const name of optional) expect(Object.keys(vars)).not.toContain(name);
    expect(css).toContain("letter-spacing:var(--ot-heading-tracking,-.005em);word-spacing:var(--ot-heading-words,normal)");
    // Unset, the dashboard's section headings keep .dash h2's 1.1rem.
    expect(css).toContain("font-size:var(--ot-section-heading-size,1.1rem)");
    // Futprep's sign-in and join button and eyebrow take the look's colours.
    expect(css).toContain(".owner-theme .futprep-theme.theme-night .primary-button:not(.site-shell-header *,.site-shell-footer *,.staff-workspace-header *):not(:hover){background:var(--ot-signal)}");
    expect(css).toContain(".owner-theme .futprep-theme.theme-night .eyebrow{color:var(--ot-link)}");
    // Staff fields edged in the muted colour (3:1 or more), staff screens only.
    expect(css).toContain(".owner-theme .staff-workspace :is(input:not([type=checkbox],[type=radio]),select,textarea){border-color:var(--muted)}");
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((rule) => rule.trim()).filter(Boolean);
    for (const rule of rules) {
      const selector = rule.slice(0, rule.indexOf("{"));
      // The one rule outside: the logo strip, hidden unless themed.
      if (selector.trim() === ".owner-brand") expect(rule).toContain("display:none");
      else for (const part of selector.split(/,(?![^(]*\))/)) expect(part.trim().startsWith(".owner-theme")).toBe(true);
    }
  });

  it("restyles headings and buttons (hover included) only outside PortPass's header, footer and the Futprep staff bar", () => {
    const css = readFileSync("app/business/owner-theme.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors = css.split("}").map((rule) => rule.slice(0, rule.indexOf("{")).trim()).filter(Boolean);
    const touching = selectors.filter((selector) => /h1|h2|primary-button|light-button|preq-btn/.test(selector));
    expect(touching.some((selector) => selector.includes(":hover"))).toBe(true);
    for (const selector of touching) expect(selector).toContain(":not(.site-shell-header *,.site-shell-footer *,.staff-workspace-header *)");
  });
});
