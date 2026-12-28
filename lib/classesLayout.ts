// The "classes" page layout (Bex via HQ, 28 Dec 2026: Tyra's page "similar
// to Futprep's but with her style and her colour"). Any business whose row
// has identity_layout = 'classes' gets it; everything on it comes from the
// business's own data. Pure, shared by the page and the tests.
import type { FutprepAvailability } from "@/db/registrations";
import { AA, businessTheme, contrast, shadeUntil } from "@/lib/businessTheme";
import { isAnyAge } from "@/lib/futprepClasses";

export const CLASSES_LAYOUT = "classes";

export function isClassesLayout(layout: string | null | undefined): boolean {
  return layout === CLASSES_LAYOUT;
}

const DEFAULT_PAPER = "#F7F4EF";

function validHex(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toUpperCase() : null;
}

export type ClassesTheme = {
  // The dark page (hero, how it works, closing band) and the text on it.
  deep: string;
  onDeep: string;
  mutedOnDeep: string;
  // Highlights on the dark page (kicker, a word in the headline) and the
  // main button: its fill and the text on it.
  accent: string;
  onAccent: string;
  // The light sections, the text on them, quieter text and small coloured
  // text (kickers, step numbers).
  paper: string;
  onPaper: string;
  mutedOnPaper: string;
  accentOnPaper: string;
};

// organizations.theme may give: background (the dark page; already read by
// lib/businessTheme.ts), accent, accentDark and paper. Each is used only
// where the text on it reads at AA; otherwise a colour derived from the
// brand colour takes its place, so no business can make its page unreadable.
export function classesTheme(brandColor: string | null, theme?: unknown): ClassesTheme {
  const base = businessTheme(brandColor, theme);
  const given = (theme && typeof theme === "object" ? theme : {}) as Record<string, unknown>;
  const deep = base.pageBg;
  const onDeep = base.pageInk;

  const accentGiven = validHex(given.accent);
  const accent = accentGiven && contrast(accentGiven, deep) >= AA ? accentGiven : base.pageLink;
  // The accent always reads on the dark page, so the dark page reads on it.
  const onAccent = deep;

  const paperGiven = validHex(given.paper);
  // Text on the paper is the dark page's colour, darkened where needed.
  const readsOn = (ground: string) => shadeUntil(deep, ground, "darker");
  const paper = paperGiven && contrast(readsOn(paperGiven), paperGiven) >= AA ? paperGiven : DEFAULT_PAPER;
  const onPaper = readsOn(paper);
  const accentDarkGiven = validHex(given.accentDark);
  const accentOnPaper = accentDarkGiven && contrast(accentDarkGiven, paper) >= AA ? accentDarkGiven : shadeUntil(base.brandText, paper, "darker");

  return {
    deep,
    onDeep,
    mutedOnDeep: base.pageMuted,
    accent,
    onAccent,
    paper,
    onPaper,
    mutedOnPaper: shadeUntil("#5C5668", paper, "darker"),
    accentOnPaper,
  };
}

export function classesThemeVars(t: ClassesTheme): Record<string, string> {
  return {
    "--cl-deep": t.deep,
    "--cl-on-deep": t.onDeep,
    "--cl-muted-on-deep": t.mutedOnDeep,
    "--cl-accent": t.accent,
    "--cl-on-accent": t.onAccent,
    "--cl-paper": t.paper,
    "--cl-on-paper": t.onPaper,
    "--cl-muted-on-paper": t.mutedOnPaper,
    "--cl-accent-on-paper": t.accentOnPaper,
  };
}

// The hero's big line: theme.headline when the business gave a short one,
// else its name.
export function heroTitle(name: string, theme?: unknown): { title: string; isName: boolean } {
  const headline = theme && typeof theme === "object" ? (theme as Record<string, unknown>).headline : null;
  const text = typeof headline === "string" ? headline.trim() : "";
  return text && text.length <= 80 ? { title: text, isName: false } : { title: name, isName: true };
}

// A class is online when its location starts with the word "Online"
// ("Online", "Online (Zoom)"); the same rule as the registration form.
export function isOnlineLocation(location: string | null | undefined): boolean {
  return /^online\b/i.test((location ?? "").trim());
}

export type ClassFacts = { ages: string; online: boolean };

// What a class card says about who it is for and where, from the business's
// open public classes, by slug (the offering's slug equals its class's).
export function classFactsOf(offers: FutprepAvailability[]): Record<string, ClassFacts> {
  const facts: Record<string, ClassFacts> = {};
  for (const offer of offers) {
    if (facts[offer.slug]) continue;
    const ages = offer.audience === "adults" ? "Adults" : isAnyAge(offer) ? "All ages" : `Ages ${offer.ageLabel}`;
    facts[offer.slug] = { ages, online: isOnlineLocation(offer.location) };
  }
  return facts;
}

export type ClassStep = { title: string; text: string };

// How it works, in three steps. Payment is cash or bank transfer, paid to
// the business directly (PortPass never holds money; no card payments).
export function classSteps(businessName: string, online: boolean): ClassStep[] {
  return [
    { title: "Register", text: "Fill in one short form. It takes about two minutes." },
    { title: `Pay ${businessName} directly`, text: "In cash or by bank transfer. PortPass never holds your money." },
    online
      ? { title: "Get the class link", text: `${businessName} sends you the link to join the class online.` }
      : { title: "Come to the first class", text: `${businessName} confirms your place and the details.` },
  ];
}
