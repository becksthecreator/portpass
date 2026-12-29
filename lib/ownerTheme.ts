// The owner's screens in the business's own look (Bex, 28 Dec 2026: "make
// tyras dashboard and account look similar to her page itself"). A
// business on the classes layout (lib/classesLayout.ts) gets its owner
// screens (/business/<slug>/...) and, when it is the person's only such
// business, their account in the same colours and type as its page. Every
// other business keeps PortPass's look exactly: nothing here applies.
//
// The owner screens are drawn in the night theme, which runs on a handful
// of colour tokens (app/globals.css .theme-night). This works out values
// for those tokens from the business's colours, each text pair checked at
// AA, and app/business/owner-theme.css swaps them in.
import { AA, contrast, shadeUntil, WHITE } from "@/lib/businessTheme";
import { classesTheme, isClassesLayout } from "@/lib/classesLayout";

export type OwnerTheme = {
  bg: string;
  surface: string;
  line: string;
  tint: string;
  text: string;
  muted: string;
  link: string;
  // Primary buttons: white text on this, at AA.
  signal: string;
  signalHover: string;
  // Heading spacing, set only by a look that needs its own. Left out, the
  // headings keep the spacing the classes layout has always had.
  headingTracking?: string;
  headingWordSpacing?: string;
  // The owner dashboard's small section headings (Money, Attendance).
  sectionHeadingSize?: string;
  sectionHeadingTracking?: string;
};

function hex(value: number): string {
  return Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, "0");
}

// `amount` of `b` mixed into `a` (0 to 1).
export function mix(a: string, b: string, amount: number): string {
  const channels = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [channels(a), channels(b)];
  return `#${x.map((v, i) => hex(v + (y[i] - v) * amount)).join("")}`.toUpperCase();
}

export function ownerTheme(brandColor: string | null, theme?: unknown): OwnerTheme {
  const c = classesTheme(brandColor, theme);
  const bg = c.deep;
  // Cards sit a step lighter than the ground; less of a step if the text
  // would stop reading.
  let surface = mix(bg, WHITE, 0.08);
  for (let step = 0.07; step > 0 && contrast(c.onDeep, surface) < AA; step -= 0.01) surface = mix(bg, WHITE, step);
  const readsOnBoth = (colour: string) => shadeUntil(shadeUntil(colour, bg, "lighter"), surface, "lighter");
  const signal = contrast(WHITE, c.button) >= AA ? c.button : shadeUntil(c.button, WHITE, "darker");
  return {
    bg,
    surface,
    line: mix(bg, WHITE, 0.2),
    tint: mix(bg, WHITE, 0.14),
    text: readsOnBoth(c.onDeep),
    muted: readsOnBoth(c.mutedOnDeep),
    link: readsOnBoth(c.accent),
    signal,
    signalHover: mix(signal, "#000000", 0.18),
  };
}

export function ownerThemeVars(t: OwnerTheme): Record<string, string> {
  return {
    "--ot-bg": t.bg,
    "--ot-surface": t.surface,
    "--ot-line": t.line,
    "--ot-tint": t.tint,
    "--ot-text": t.text,
    "--ot-muted": t.muted,
    "--ot-link": t.link,
    "--ot-signal": t.signal,
    "--ot-signal-hover": t.signalHover,
    ...(t.headingTracking ? { "--ot-heading-tracking": t.headingTracking } : {}),
    ...(t.headingWordSpacing ? { "--ot-heading-words": t.headingWordSpacing } : {}),
    ...(t.sectionHeadingSize ? { "--ot-section-heading-size": t.sectionHeadingSize } : {}),
    ...(t.sectionHeadingTracking ? { "--ot-section-heading-tracking": t.sectionHeadingTracking } : {}),
  };
}

// Futprep (Bex, 28 Dec 2026: "also do the same for the futprep dash board").
// Its page is its own design, not a layout from its row: look B "Matchday"
// (app/sports-fitness/futprep-athletics/futprep-matchday.css), black, pink
// and bone. Its owner and staff screens take those colours as the page uses
// them, not a palette worked out from its brand colour. The owner home puts
// a white tile behind the business's own logo file, whatever that file is
// (owner-theme.css .owner-brand img); the look never recolours it.
// Look only: if Futprep's slug ever changes, its owner screens
// (/business/<slug>) fall back to PortPass's look. The staff screens set the
// look in app/futprep/staff/layout.tsx and don't read the slug.
export const FUTPREP_SLUG = "futprep";
export const FUTPREP_PAGE_COLOURS = {
  black: "#121212",
  pink: "#D6336C",
  pinkInk: "#B81F55",
  pinkGlow: "#F06A9A",
  bone: "#F2EFEA",
  stone: "#A8A194",
} as const;

export function futprepOwnerTheme(): OwnerTheme {
  const c = FUTPREP_PAGE_COLOURS;
  const bg = c.black;
  return {
    bg,
    surface: mix(bg, WHITE, 0.08),
    line: mix(bg, WHITE, 0.2),
    tint: mix(bg, WHITE, 0.14),
    text: c.bone,
    muted: c.stone,
    link: c.pinkGlow,
    signal: c.pink,
    signalHover: c.pinkInk,
    // The page's heading tracking (futprep-matchday.css: .fm h1). At this
    // width a plain space all but vanishes in longer headings ("Futprep
    // overview."), so the words get a little room; the page has no such line.
    headingTracking: ".005em",
    headingWordSpacing: ".12em",
    // The page never sets this type below 26px, and at that size it opens
    // the tracking (.fm-hero-name, .fm-card-foot b), so the small dashboard
    // headings do the same.
    sectionHeadingSize: "26px",
    sectionHeadingTracking: ".02em",
  };
}

export type OwnerLookRow = { slug?: string | null; identityLayout: string | null; brandColor: string | null; theme: unknown };

// The look for a business's owner screens, or null for PortPass's own.
export function ownerLookOf(row: OwnerLookRow | null): OwnerTheme | null {
  if (row?.slug === FUTPREP_SLUG) return futprepOwnerTheme();
  if (!row || !isClassesLayout(row.identityLayout)) return null;
  const look = ownerTheme(row.brandColor, row.theme);
  // The owner screens are a dark design: a business whose ground is light
  // keeps PortPass's look rather than a half-fitting one.
  return contrast(WHITE, look.bg) >= AA ? look : null;
}
