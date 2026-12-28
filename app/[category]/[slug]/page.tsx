import type { Metadata } from "next";
import { NOT_FOUND_METADATA } from "@/lib/notFoundMetadata";
import { notFound, permanentRedirect } from "next/navigation";
import { sectionForPath } from "@/lib/sectionPath";
import { CategoryPage, liveBusinessNames } from "@/app/_components/CategoryPage";
import { OrganizationTemplate } from "@/app/_components/blocks/OrganizationTemplate";
import { JsonLd } from "@/app/_components/seo/JsonLd";
import { RelatedInSection } from "@/app/_components/seo/RelatedInSection";
import { InOurGuides } from "@/app/guides/InOurGuides";
import "@/app/_components/seo/seo.css";
import { fromPriceCents, listingJsonLd } from "@/lib/seo/fromListing";
import { absoluteUrl } from "@/lib/seo/jsonLd";
import { directoryHref, ownPageElsewhere } from "@/app/_components/blocks/directoryHref";
import { businessDescription, businessTitle, sectionDescription, sectionTitle } from "@/lib/seo/titles";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { bizDisplay, ppDisplay, ppSans } from "@/app/fonts";
import { listSections } from "@/db/categories";
import { getOrganizationListingBySlug } from "@/db/organizations";
import { listFutprepOffers } from "@/db/registrations";
import { futprepOpenProgrammes, futprepTermPrices, termPricesOf } from "@/db/futprepTermPrices";
import { classFactsOf, isClassesLayout } from "@/lib/classesLayout";
import { mayBeClass, termBadge, withTermPrices } from "@/lib/futprepTermPrices";
import { BOOKING_EXCLUDED_SLUGS } from "@/lib/bookings/rules";

// /{section}/{slug} is a subcategory first, then a live business in that
// section -- the convention directoryHref() has pointed at all along.
// Slugs are kept from colliding at write time (lib/reservedSlugs.ts plus a
// check against the categories table), so the order here is a tie-break
// that should never actually matter.
// A hidden section (Admin -> Sections) has no section or subsection pages,
// but a live business filed under it keeps its own page and register page
// (Education & Tutoring goes in hidden, 10 Dec 2026: Tyra's Tutoring is live
// before the section is shown).
// ISR (speed brief, 29 Sept): five-minute cache, rebuilt on demand; no
// build-time prerender (the params list is empty), so CI's credential-less
// build never has to reach the database.
export const revalidate = 300;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type Params = Promise<{ category: string; slug: string }>;

async function resolve(category: string, slug: string) {
  const found = sectionForPath(await listSections({ includeHidden: true }).catch(() => []), category, slug);
  if (!found) return null;
  const { section, subcategory } = found;
  if (subcategory) return { section, subcategory, listing: null, badge: undefined, classFacts: undefined };
  const listing = await getOrganizationListingBySlug(slug).catch(() => null);
  if (!listing || listing.organization.primaryCategory !== category) return null;
  if (listing.organization.status !== "live" && listing.organization.status !== "approved") return null;
  // A class's price and dates come from its open term, as the register
  // form charges them (lib/futprepTermPrices.ts), and the term is the page's badge.
  // The classes layout also says who each class is for and whether it's
  // online, from the same open classes (lib/classesLayout.ts).
  if (isClassesLayout(listing.organization.identityLayout)) {
    const open = await futprepOpenProgrammes(listing.organization.id);
    const classTerms = termPricesOf(open);
    return { section, subcategory: null, listing: withTermPrices(listing, classTerms), badge: classTerms.length ? termBadge(classTerms) : undefined, classFacts: classFactsOf(open) };
  }
  const terms = listing.offerings.some(mayBeClass) ? await futprepTermPrices(listing.organization.id) : [];
  return { section, subcategory: null, listing: withTermPrices(listing, terms), badge: terms.length ? termBadge(terms) : undefined, classFacts: undefined };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { category, slug } = await params;
  const resolved = await resolve(category, slug);
  if (!resolved) return NOT_FOUND_METADATA;
  if (resolved.subcategory) {
    const names = await liveBusinessNames(category, slug);
    const title = sectionTitle(resolved.section.name, resolved.subcategory.name);
    const description = sectionDescription(resolved.subcategory.name, names);
    return {
      title,
      description,
      alternates: { canonical: `https://portpassbahamas.com/${category}/${slug}` },
      openGraph: { type: "website", siteName: "PortPass Bahamas", title, description, url: `https://portpassbahamas.com/${category}/${slug}` },
      robots: names.length === 0 ? { index: false, follow: true } : undefined,
    };
  }
  const listing = resolved.listing!;
  const org = listing.organization;
  const what = resolved.section.subcategories.find((sub) => sub.slug === org.subcategory)?.name ?? resolved.section.name;
  const title = businessTitle(org.name, what, org.area, org.island);
  const description = businessDescription(org.name, org.oneLiner ?? org.description, fromPriceCents(listing));
  return {
    title,
    description,
    // One address per business: where directoryHref sends people (Futprep
    // and Bahamas Weddings By The Sea have their own pages).
    alternates: { canonical: absoluteUrl(directoryHref(org.slug, org.primaryCategory)) },
    openGraph: { type: "website", siteName: "PortPass Bahamas", title, description, url: absoluteUrl(directoryHref(org.slug, org.primaryCategory)) },
    twitter: { card: "summary_large_image", title, description },
  };
}

// Whether the business has a class or camp open for registration today.
// Decoration on the page: a failed read just leaves the usual button.
async function hasOpenRegistration(organizationId: number): Promise<boolean> {
  try {
    return (await listFutprepOffers({ publicOnly: true, organizationId })).length > 0;
  } catch {
    return false;
  }
}

export default async function SectionSlugPage({ params }: { params: Params }) {
  const { category, slug } = await params;
  const resolved = await resolve(category, slug);
  if (!resolved) notFound();
  if (resolved.subcategory) return <CategoryPage section={resolved.section} subcategory={resolved.subcategory} />;

  const listing = resolved.listing!;
  // Futprep's and Bahamas Weddings By The Sea's generic addresses open
  // their own pages (a business under a hidden section has a page here
  // since 10 Dec, so /weddings/bahamas-weddings would otherwise be a copy).
  const elsewhere = ownPageElsewhere(listing.organization.slug, listing.organization.primaryCategory, `/${category}/${slug}`);
  if (elsewhere) permanentRedirect(elsewhere);
  // The classes layout keeps PortPass's Archivo headings; the shared
  // template keeps its serif (app/fonts.ts).
  const display = isClassesLayout(listing.organization.identityLayout) ? ppDisplay : bizDisplay;
  return (
    <div className={`${display.variable} ${ppSans.variable}`}>
      <JsonLd data={listingJsonLd(listing, directoryHref(listing.organization.slug, listing.organization.primaryCategory))} />
      <SiteHeader breadcrumb={[...(resolved.section.isVisible ? [{ label: resolved.section.name, href: `/${category}` }] : []), { label: listing.organization.name, href: `/${category}/${slug}` }]} />
      <OrganizationTemplate
        listing={listing}
        registerHref={(await hasOpenRegistration(listing.organization.id)) ? `/${category}/${slug}/register` : null}
        // Booking requests (brief 19, part A). Futprep's own pages and
        // private-session requests stay as they are.
        bookBase={BOOKING_EXCLUDED_SLUGS.includes(slug) ? null : `/${category}/${slug}`}
        badge={resolved.badge}
        classFacts={resolved.classFacts}
      />
      <RelatedInSection section={category} sectionName={resolved.section.name} exceptSlug={slug} />
      <InOurGuides organizationSlug={slug} />
      <SiteFooter orgLine={`${listing.organization.name} · Booking and payments powered by PortPass`} />
    </div>
  );
}
