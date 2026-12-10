import { notFound } from "next/navigation";
import { getOrganizationListingBySlug } from "@/db/organizations";
import { futprepOpenProgrammes, termPricesOf } from "@/db/futprepTermPrices";
import { listComingProgrammes } from "@/db/programmeInterest";
import { termBadge, withTermPrices } from "@/lib/futprepTermPrices";
import { withProgrammeCards } from "@/lib/futprepProgrammeCards";
import { classCards, privateSessionLines, termStartsLine, waitlistCards } from "@/lib/futprepMatchday";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { ppSans } from "@/app/fonts";
import { JsonLd } from "@/app/_components/seo/JsonLd";
import { RelatedInSection } from "@/app/_components/seo/RelatedInSection";
import { InOurGuides } from "@/app/guides/InOurGuides";
import "@/app/_components/seo/seo.css";
import { fromPriceCents, listingJsonLd } from "@/lib/seo/fromListing";
import { businessDescription, businessTitle } from "@/lib/seo/titles";
import { FutprepMatchday } from "./FutprepMatchday";

// ISR: five-minute cache, like every business page.
export const revalidate = 300;

const ORG_SLUG = "futprep";
const REGISTER_PATH = "/futprep/register";

// Futprep's page, look B "Matchday" (Bex's pick, 10 Dec 2026). The class
// cards are its public programmes with an open term, from the rows the
// register form lists; programmes marked coming soon get a waitlist card
// with no price, time or place (lib/futprepMatchday.ts).
async function loadListing() {
  const [listing, programmes] = await Promise.all([getOrganizationListingBySlug(ORG_SLUG).catch(() => null), futprepOpenProgrammes()]);
  if (!listing) return null;
  const terms = termPricesOf(programmes);
  const coming = await listComingProgrammes(listing.organization.id).catch((error: unknown) => {
    console.error("futprep page: could not read the coming programmes", error instanceof Error ? error.message : "unknown error");
    return [];
  });
  const priced = withProgrammeCards(withTermPrices(listing, terms), programmes);
  const classes = classCards(programmes, listing.offerings, REGISTER_PATH);
  return {
    listing: priced,
    badge: termBadge(terms),
    classes,
    waitlist: waitlistCards(coming, classes),
    privateLines: privateSessionLines(listing.offerings),
    termName: terms.length ? [...terms].sort((a, b) => a.termStartDate.localeCompare(b.termStartDate))[0].termName : null,
    startsLine: termStartsLine(programmes),
  };
}

export async function generateMetadata() {
  const listing = (await loadListing())?.listing;
  if (!listing) return { title: "Futprep Athletics | PortPass Bahamas" };
  const { organization } = listing;
  const title = businessTitle(organization.name, "Kids' football programmes", organization.area, organization.island);
  const description = businessDescription(organization.name, organization.oneLiner ?? organization.description, fromPriceCents(listing));
  return {
    title,
    description,
    alternates: { canonical: "https://portpassbahamas.com/sports-fitness/futprep-athletics" },
    openGraph: { type: "website", siteName: "PortPass Bahamas", title, description, url: "https://portpassbahamas.com/sports-fitness/futprep-athletics" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function FutprepOrganizationPage() {
  const loaded = await loadListing();
  if (!loaded) notFound();
  const { listing } = loaded;

  return (
    <div className={ppSans.variable}>
      <JsonLd data={listingJsonLd(listing, "/sports-fitness/futprep-athletics")} />
      <SiteHeader breadcrumb={[{ label: "Sports & Fitness", href: "/sports-fitness" }, { label: listing.organization.name, href: "/sports-fitness/futprep-athletics" }]} />
      <FutprepMatchday
        listing={listing}
        badge={loaded.badge}
        classes={loaded.classes}
        waitlist={loaded.waitlist}
        privateLines={loaded.privateLines}
        termName={loaded.termName}
        startsLine={loaded.startsLine}
        registerPath={REGISTER_PATH}
      />
      <RelatedInSection section="sports-fitness" sectionName="Sports & Fitness" exceptSlug="futprep" />
      <InOurGuides organizationSlug="futprep" />
      <SiteFooter orgLine={`${listing.organization.name} · Booking and payments powered by PortPass`} />
    </div>
  );
}
