import Link from "next/link";
import { ppDisplay, ppSans } from "./fonts";
import { ProwMoment } from "./_components/motion/ProwMoment";
import { FrontDoor } from "./_components/FrontDoor";
import { BusinessCarousel } from "./_components/BusinessCarousel";
import { OpenNowCards, type OpenNowCard } from "./_components/OpenNowCards";
import { IndustryGrid } from "./_components/SectionGrid";
import { Reveal } from "./_components/motion/Reveal";
import { PageTransition } from "./_components/motion/PageTransition";
import { OpenNowSkeleton } from "./_components/motion/Skeleton";
import { Suspense } from "react";
import { HomePerksRow } from "./_components/perks/HomePerksRow";
import { PERKS } from "@/lib/hiddenFeatures";
import { MARKET_TAGLINE } from "@/lib/market/copy";
import { DEFAULT_BRAND } from "./_components/blocks/brand";
import { categoryLabel } from "./_components/blocks/categoryLabel";
import { directoryHref } from "./_components/blocks/directoryHref";
import { getFutprepAvailability, type FutprepAvailability } from "@/db/registrations";
import { getSiteContent } from "@/db/siteContent";
import { getWeddingSiteSettings, DEFAULT_SETTINGS, type WeddingSiteSettings } from "@/db/weddingSite";
import { listOpenNowBusinesses, type OrganizationDirectoryEntry } from "@/db/organizations";
import { withOneRetry } from "@/db/supabase";
import { orderBySpotlight } from "@/lib/siteContent";
import { programTimeRange } from "./futprep/config";
import { classesOpenNowCard, closesInLabel, datedOfferLine, orderOpenNow } from "@/lib/openNow";
import { isClassesLayout } from "@/lib/classesLayout";
import { futprepOpenProgrammes } from "@/db/futprepTermPrices";
import "./phase1.css";
import { SiteHeader } from "./_components/SiteHeader";
import { SiteFooter } from "./_components/SiteFooter";
import { JsonLd } from "./_components/seo/JsonLd";
import { homeJsonLd } from "@/lib/seo/jsonLd";

// The homepage is the highest-traffic page on the site, and every one of
// these three queries is decoration on top of static page structure (the
// "Open now" card lines, the section grid's Live chips) -- not something
// worth a hard crash over. Found while investigating the 25 Sept /weddings
// outage (Part 1b): the same PGRST303 clock-skew rejection had ALSO been
// hitting the directory read on this exact route, and
// getWeddingSiteSettings() here too. Same retry-then-fallback pattern as
// /weddings.
async function safeAvailability(): Promise<FutprepAvailability[]> {
  try {
    return await withOneRetry(() => getFutprepAvailability());
  } catch (error) {
    console.error("homepage: futprep availability fetch failed, using the generic card line", error);
    return [];
  }
}

async function safeWeddingSettings(): Promise<WeddingSiteSettings> {
  try {
    return await withOneRetry(() => getWeddingSiteSettings());
  } catch (error) {
    console.error("homepage: wedding site settings fetch failed, using defaults", error);
    return DEFAULT_SETTINGS;
  }
}

async function safeDirectory(): Promise<OrganizationDirectoryEntry[]> {
  try {
    // Every live business, Bahamas Weddings By The Sea included (it left
    // the directory when it moved to its own domain; see db/organizations).
    return await withOneRetry(() => listOpenNowBusinesses());
  } catch (error) {
    console.error("homepage: organization directory fetch failed, hiding the open-now cards", error);
    return [];
  }
}

// Title, description, and Open Graph/Twitter tags are inherited from the
// root layout -- they're identical for "/", so there's nothing to override.

// ISR (speed brief, 29 Sept): rendered once, cached five minutes, rebuilt on
// the next request; every listing write calls lib/revalidate.bumpListings()
// so edits still appear at once. Nothing here reads cookies or headers --
// the header's signed-in state is hydrated client-side (HeaderAccount).
export const revalidate = 300;

// The home page's own canonical (the layout's metadata has none, and a
// canonical there would point every page at "/").
export const metadata = { alternates: { canonical: "/" } };

// Below this many businesses the carousel is replaced by equal cards.
const CAROUSEL_FROM = 4;

export default async function Home() {
  // Brief 22 (M5): the wedding desk's live numbers (years, reviews) are the
  // one read the page's shape does not depend on, so the "Open now" strip
  // waits for them behind a skeleton with exactly as many cards as it will
  // hold; everything else, the Departure Board included, is read up front.
  const weddingSettings = safeWeddingSettings();
  const [availability, listed, content] = await Promise.all([safeAvailability(), safeDirectory(), getSiteContent()]);
  // The order the founders chose in Admin -> Content; the rest follow.
  const directory = orderBySpotlight(listed, content.spotlight);
  const carousel = directory.length >= CAROUSEL_FROM;
  const campsOpen = availability.filter((offer) => offer.programType === "camp");
  const futprepListed = directory.some((biz) => biz.slug === "futprep");
  // The camps that get their own card: only while Futprep is listed.
  const campCards = futprepListed ? campsOpen.length : 0;
  // One card per dated offer, and one per business unless the carousel shows them.
  const openNowCount = campCards + (carousel ? 0 : directory.length);


  return (
    <PageTransition>
    <main className={`home-theme ${ppDisplay.variable} ${ppSans.variable}`} data-world="portpass">
      {/* Who PortPass is, and the site search (brief 11). */}
      <JsonLd data={homeJsonLd()} />
      <ProwMoment />
      <a className="home-skip-link" href="#chooser">Skip to browse</a>

      <SiteHeader tide />
      {/* The live listings sit inside the hero, right under the search, and
          the red "Explore live listings" button jumps to them (11 Dec 2026). */}
      <FrontDoor
        liveCount={directory.length}
        listings={
          <>
            <Suspense fallback={openNowCount > 0 ? <OpenNowSkeleton cards={openNowCount} camps={campCards} /> : null}>
              <OpenNowSection directory={directory} availability={availability} weddingSettings={weddingSettings} carousel={carousel} />
            </Suspense>
            {carousel && <BusinessCarousel businesses={directory} />}
          </>
        }
      />


      {/* Member perks (brief 10): hidden until three are live, and while
          PERKS is off (lib/hiddenFeatures.ts). */}
      {PERKS && <HomePerksRow />}

      {/* Brief 22 (M1): the section headings rise in as they come into
          view. The sections' own contents follow in M3. */}
      <section className="home-chooser" id="chooser">
        <Reveal className="home-section-heading" variant="rise">
          <span className="home-eyebrow">Browse by industry</span>
          <h2>Where do you want to go?</h2>
        </Reveal>
        <IndustryGrid />
      </section>

      <section className="home-how" id="how-it-works">
        <Reveal className="home-section-heading" variant="rise">
          <span className="home-eyebrow">How PortPass works</span>
          <h2>Two ways to use it.</h2>
        </Reveal>
        {/* Brief 22 (M3): each track is a stagger; a line down its left
            draws as it scrolls into view and each number counts in. */}
        <div className="home-how-grid">
          <div className="home-how-track">
            <h3>If you&rsquo;re booking</h3>
            <div className="home-how-steps-wrap">
              <Reveal as="ol" className="home-how-steps" variant="rise" stagger>
                <li><span className="home-how-num">1</span><span>Find a class, tour, table or appointment</span></li>
                <li><span className="home-how-num">2</span><span>Book online. Pay the business directly, by cash or bank transfer</span></li>
                <li><span className="home-how-num">3</span><span>Your confirmation comes by email, with the details you need</span></li>
              </Reveal>
              <svg className="home-how-line" viewBox="0 0 2 100" preserveAspectRatio="none" aria-hidden="true"><path d="M1 0 V100" pathLength="100" /></svg>
              <HowFerry />
            </div>
          </div>
          <div className="home-how-track">
            <h3>If you run a business</h3>
            <div className="home-how-steps-wrap">
              <Reveal as="ol" className="home-how-steps" variant="rise" stagger>
                <li><span className="home-how-num">1</span><span>Your listing goes live with real availability and prices</span></li>
                <li><span className="home-how-num">2</span><span>Customers register themselves, and you see who&rsquo;s paid</span></li>
                <li><span className="home-how-num">3</span><span>You see who&rsquo;s coming and what&rsquo;s been collected, on one screen</span></li>
              </Reveal>
              <svg className="home-how-line" viewBox="0 0 2 100" preserveAspectRatio="none" aria-hidden="true"><path d="M1 0 V100" pathLength="100" /></svg>
              <HowFerry />
            </div>
          </div>
        </div>
      </section>

      {/* Adding PortPass to a phone, moved here from the hero's red button
          (11 Dec 2026). The footer links to /app too. */}
      <section className="home-install" aria-labelledby="home-install-title">
        <div>
          <span className="home-eyebrow">On your phone</span>
          <h2 id="home-install-title">Add PortPass to your phone.</h2>
          <p>Put PortPass on your home screen and open it like an app.</p>
        </div>
        <Link className="home-button" href="/app">Add PortPass to your phone</Link>
      </section>

      {/* Brief 22 (M3): deck until it enters, then the ink layer eases in
          and the words and the button arrive after it, the button last. */}
      <Reveal as="section" className="home-business" variant="rise" stagger>
        <div>
          <span className="home-eyebrow">For business</span>
          <h2>A new set of eyes for your business.</h2>
          <p>PortPass is a Bahamian tech company. We set up your booking page, keep your records straight and show you what&rsquo;s working. Futprep Athletics runs its bookings on PortPass. Yours can too.</p>
        </div>
        <div className="home-business-action">
          <Link className="home-button home-button-light" href="/business">Learn more →</Link>
        </div>
      </Reveal>

      <SiteFooter tide orgLine={MARKET_TAGLINE} />
    </main>
    </PageTransition>
  );
}

// The Ferry Route's ferry on a How-it-works line (brief 22, M5): it rides
// from the first step to the last as the line draws, behind the step
// numbers (lib/motion/public.css). Decorative.
function HowFerry() {
  return (
    <span className="home-how-ferry" aria-hidden="true">
      <svg viewBox="0 0 16 10" width="14" height="9" focusable="false">
        <path d="M0 6H16L13.5 10H2.5Z" />
        <path d="M3 3H11V6H3Z" />
        <path d="M8 0H10V3H8Z" />
      </svg>
    </span>
  );
}

// The "Open now" strip once the wedding desk's numbers are in (brief 22,
// M5: it streams in behind OpenNowSkeleton while they are read).
async function OpenNowSection({
  directory,
  availability,
  weddingSettings: weddingPromise,
  carousel,
}: {
  directory: OrganizationDirectoryEntry[];
  availability: FutprepAvailability[];
  weddingSettings: Promise<WeddingSiteSettings>;
  carousel: boolean;
}) {
  const weddingSettings = await weddingPromise;
  // The Saturday-class line: camps have their own page and card.
  const termClasses = availability.filter((offer) => offer.programType === "term");
  const futprepProgram = termClasses[0];
  const spotsThisWeek = termClasses.reduce((sum, program) => sum + program.spotsRemaining, 0);

  // The two businesses that are live today get their real numbers; anyone
  // who joins later gets their one-liner and an "Explore" button until
  // their own live line exists.
  // A business on the classes layout gets a Register button and its seats
  // left, from its public open classes (one read each; a failed read is
  // no classes, so the card keeps "Explore").
  const openClassesBySlug = new Map(
    await Promise.all(
      directory
        .filter((biz) => isClassesLayout(biz.identityLayout) && typeof biz.id === "number")
        .map(async (biz) => [biz.slug, await futprepOpenProgrammes(biz.id)] as const),
    ),
  );
  const businessCards: OpenNowCard[] = directory.map((biz) => {
    const base = {
      key: biz.slug,
      slug: biz.slug,
      name: biz.name,
      logoUrl: biz.logoUrl,
      brand: biz.brandColor ?? DEFAULT_BRAND,
      // A business on its own domain is linked there, not to a PortPass
      // address that would only redirect.
      // Its PortPass page, even when it has its own domain (8 Dec 2026).
      href: directoryHref(biz.slug, biz.primaryCategory),
    };
    if (biz.slug === "futprep" && futprepProgram) {
      // still: it leads to a child's registration, so the button never squishes.
      return { ...base, name: `${biz.name}: ${futprepProgram.day} sessions`, line: `${futprepProgram.day}s ${programTimeRange(futprepProgram)} · ${futprepProgram.location} · ${spotsThisWeek} spots open`, cta: "Register a child", still: true };
    }
    if (biz.slug === "bahamas-weddings") {
      return { ...base, line: `${weddingSettings.yearsExperience} years · ${weddingSettings.reviewCount} five-star reviews · Nassau`, cta: "Plan a wedding" };
    }
    const classesCard = classesOpenNowCard(biz, openClassesBySlug.get(biz.slug) ?? []);
    if (classesCard) return { ...base, ...classesCard };
    return { ...base, line: biz.oneLiner ?? (biz.primaryCategory ? categoryLabel(biz.primaryCategory) ?? "" : ""), cta: "Explore" };
  });

  // Dated offers that are open for registration today (camps): each gets
  // its own card with its dates, price and how long is left. From the
  // data, so the next camp appears and the last one leaves on its own.
  const futprep = directory.find((biz) => biz.slug === "futprep");
  const datedCards: OpenNowCard[] = futprep
    ? availability
        .filter((offer) => offer.programType === "camp")
        .map((camp) => ({
          key: `futprep:${camp.slug}:${camp.termId}`,
          slug: futprep.slug,
          name: camp.name,
          by: futprep.name,
          logoUrl: futprep.logoUrl,
          brand: futprep.brandColor ?? DEFAULT_BRAND,
          href: "/futprep/camps",
          line: `${datedOfferLine(camp)}${camp.spotsRemaining === 0 ? " · full, waitlist open" : ""}`,
          cta: "See the camp",
          chip: closesInLabel(camp.registrationClosesAt),
          closesAt: camp.registrationClosesAt,
          // A children's camp: the button never squishes.
          still: true,
        }))
    : [];
  // Soonest to close first, then the businesses in the founders' order.
  // With a carousel of businesses, the dated offers still get their cards.
  const cards = orderOpenNow([...datedCards, ...businessCards]);
  return <OpenNowCards cards={carousel ? orderOpenNow(datedCards) : cards} />;
}
