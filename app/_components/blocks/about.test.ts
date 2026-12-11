import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { aboutParagraphs } from "./about";
import { AboutBlock } from "./AboutBlock";
import { IdentityBlock } from "./IdentityBlock";

type IdentityProps = Parameters<typeof IdentityBlock>[0];
const hero = (props: Partial<IdentityProps>) => renderToStaticMarkup(h(IdentityBlock, { name: "TEST Tutoring", category: null, location: null, ...props }));

describe("a business page shows its own words, and never guesses it is open", () => {
  it("splits the description into paragraphs at blank lines", () => {
    expect(aboutParagraphs("One.\nStill one.\n\n\nTwo.\r\n\r\nThree.")).toEqual(["One. Still one.", "Two.", "Three."]);
    expect(aboutParagraphs("   \n\n ")).toEqual([]);
    expect(aboutParagraphs(null)).toEqual([]);
  });

  it("renders the About section only when there is a description, as text", () => {
    expect(renderToStaticMarkup(h(AboutBlock, { name: "TEST Tutoring", description: null }))).toBe("");
    const html = renderToStaticMarkup(h(AboutBlock, { name: "TEST Tutoring", description: "Small groups.\n\n<b>Not bold</b>" }));
    expect(html).toContain("About TEST Tutoring");
    expect(html).toContain("<p>Small groups.</p>");
    expect(html).toContain("&lt;b&gt;Not bold&lt;/b&gt;");
  });

  it("puts the one-liner under the name in every hero layout", () => {
    for (const props of [{ brandHeader: true }, { heroImageUrl: "https://example.com/a.jpg" }, { heroImageUrl: "https://example.com/a.jpg", layout: "split" as const }]) {
      expect(hero({ ...props, tagline: "Maths and reading, ages 6-12." })).toMatch(/<h1>TEST Tutoring<\/h1><p class="tpl-identity-tagline">Maths and reading, ages 6-12\.<\/p>/);
    }
    expect(hero({ brandHeader: true, tagline: "  " })).not.toContain("tpl-identity-tagline");
  });

  it("shows no Open now badge, only a badge the page passes", () => {
    expect(hero({ brandHeader: true })).not.toMatch(/Open now|Currently closed|tpl-badge/);
    expect(hero({ brandHeader: true, badge: "Term 2 · registration open" })).toContain("Term 2 · registration open");
  });
});
