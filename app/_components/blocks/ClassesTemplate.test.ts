import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Offering, OrganizationListing } from "@/db/organizations";
import { ClassesTemplate } from "./ClassesTemplate";

const offering = (over: Partial<Offering> = {}): Offering => ({
  id: 1, organizationId: 9, type: "program", slug: "test-biology", name: "TEST Biology Programme", summary: "TEST summary", priceCents: 40000, priceUnit: "per_month",
  priceLabel: "$400 a month · 4 months ($1,600)", inclusions: ["Small groups", "Monthly mock exams"], scheduleText: "Fridays 5:00–7:00pm", ageMin: null, ageMax: null, ageLabel: null,
  termStart: null, termEnd: null, eventDate: null, doorsTime: null, ticketUrl: null, capacity: 10, hourlyRateCents: null, dayRateCents: null, amenities: [], leadTimeText: null,
  imageUrl: null, actionUrl: "/education/test-tutoring/register?program=test-biology", isFeatured: false, ...over,
});

const listing = (org: Record<string, unknown> = {}, offerings: Offering[] = [offering()]) => ({
  organization: { id: 9, slug: "test-tutoring", name: "TEST Tutoring", primaryCategory: "education", oneLiner: "TEST one-liner", description: "First paragraph.\n\nSecond paragraph.", ownerName: null, ownerBio: null, ownerImageUrl: null, heroImageUrl: null, logoUrl: null, brandColor: "#62078A", theme: { background: "#3D0B5C", accent: "#F7A3A0", accentDark: "#B03A48", paper: "#FAF4EE" }, whatsappE164: null, identityLayout: "classes", ...org },
  offerings,
  images: [],
  faqs: [],
}) as unknown as OrganizationListing;

const FACTS = {
  ages: "All ages", online: true, day: "Friday", time: "5:00–7:00 PM", startDate: "2027-01-22", endDate: "2027-04-30",
  schedule: [{ date: "2027-03-19", off: false }, { date: "2027-03-26", off: true }, { date: "2027-04-02", off: false }],
  classCount: 2, capacity: 10, termFeeCents: 160000, closesAt: "2027-01-19T04:59:00Z",
};

const render = (props: Partial<Parameters<typeof ClassesTemplate>[0]> = {}) => renderToStaticMarkup(h(ClassesTemplate, { listing: listing(), facts: { "test-biology": FACTS }, ...props }));

describe("the classes layout page", () => {
  it("draws the business's own class: name, ages, online, group size, price and its register link", () => {
    const html = render();
    expect(html).toContain('<h1 id="cl-hero-title" class="cl-poster cl-rise"><span>TEST </span><em>Tutoring</em></h1>');
    expect(html).toContain("TEST one-liner");
    for (const text of ["TEST Biology Programme", "All ages", "Online", "Up to 10", "$400 a month · 4 months ($1,600)", "Small groups", "Monthly mock exams", "First paragraph.", "Second paragraph."]) expect(html).toContain(text);
    expect(html.match(/href="\/education\/test-tutoring\/register\?program=test-biology"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html.match(/<span class="cl-step-n" aria-hidden="true">/g)).toHaveLength(3);
    expect(html).toContain("sends you the link to join the class online");
  });

  it("lays the facts out as tiles and corner labels, and the included list as numbered folders", () => {
    const html = render();
    expect(html).toContain('data-count="6"');
    for (const big of ["Fri", "22 Jan → 30 Apr", "$400", "a month · 4 months · $1,600 in all"]) expect(html).toContain(big);
    expect(html).toContain("Online · Fridays 5:00–7:00 PM");
    expect(html.match(/class="cl-folder is-/g)).toHaveLength(2);
    expect(html).toContain('<span class="cl-folder-n">01</span>');
  });

  it("shows the term as a timetable, the break day struck through as No class", () => {
    const html = render();
    expect(html).toContain("2 classes");
    expect(html).toContain('<li class="is-off"><span class="cl-tt-n">—</span><span class="cl-tt-date">Fri 26 Mar</span><span class="cl-tt-off">No class</span></li>');
    expect(html).toContain('<span class="cl-tt-n">02</span><span class="cl-tt-date">Fri 2 Apr</span>');
  });

  it("closes on a poster with the seats and the closing day in Nassau", () => {
    const html = render();
    expect(html).toContain("Register now.");
    expect(html).toContain("18 Jan");
  });

  it("sets the business's colours on the page, never PortPass's", () => {
    const html = render();
    expect(html).toContain("--cl-deep:#3D0B5C");
    expect(html).toContain("--cl-accent:#F7A3A0");
    expect(html).toContain("--cl-paper:#FAF4EE");
  });

  it("has no image, empty frame or placeholder when the business has no photos or logo", () => {
    const html = render();
    expect(html).not.toContain("<img");
    expect(html).not.toMatch(/placeholder|lorem|coming soon/i);
  });

  it("shows the logo on its tile, and a hero photo and class photo only when given", () => {
    const html = render({ listing: listing({ logoUrl: "https://example.com/logo.png", heroImageUrl: "https://example.com/hero.jpg" }, [offering({ imageUrl: "https://example.com/class.jpg" })]) });
    expect(html).toContain("cl-hero-mark");
    expect(html).toContain("https://example.com/hero.jpg");
    expect(html).toContain("https://example.com/class.jpg");
  });

  it("says nothing about cards, a coaches band or a price it doesn't have", () => {
    const html = render({ listing: listing({}, [offering(), offering({ slug: "unpriced", name: "TEST unpriced", priceCents: null, priceLabel: undefined })]) });
    expect(html).not.toContain("TEST unpriced");
    expect(html).not.toMatch(/card payment|pay by card|coach/i);
  });

  it("falls back to the offering's own ages, and an in-person class gets no Online line or link step", () => {
    const html = render({ facts: {}, listing: listing({}, [offering({ ageMin: 6, ageMax: 12 })]) });
    expect(html).not.toContain("<dt>Where</dt>");
    expect(html).not.toContain("cl-tiles");
    expect(html).not.toContain("cl-timetable");
    expect(html).toContain("Come to the first class");
  });

  it("points the hero's Register at the class's own form before the general register page", () => {
    const html = render({ registerHref: "/education/test-tutoring/register" });
    const hero = html.slice(0, html.indexOf("cl-tiles-sec"));
    expect(hero).toContain('href="/education/test-tutoring/register?program=test-biology"');
  });

  it("labels a single class briefly instead of repeating the headline, and gives several classes a heading", () => {
    expect(render()).toContain('<h2 id="cl-classes-title" class="cl-label cl-label-lead">The class · TEST Biology Programme</h2>');
    const two = render({ listing: listing({}, [offering(), offering({ slug: "test-chem", name: "TEST Chemistry" })]) });
    expect(two).toContain('<h2 id="cl-classes-title" class="cl-display">Find your class</h2>');
    expect(two).toContain("<h3>TEST Chemistry</h3>");
  });

  it("offers WhatsApp only when the business gave a number", () => {
    expect(render()).not.toContain("wa.me");
    expect(render({ listing: listing({ whatsappE164: "+12425550142" }) })).toContain("Ask on WhatsApp");
  });
});
