// @public-route: one industry from "Browse by industry" (8 Dec 2026).
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BusinessLogo } from "@/app/_components/blocks/BusinessLogo";
import { DEFAULT_BRAND } from "@/app/_components/blocks/brand";
import { directoryHref } from "@/app/_components/blocks/directoryHref";
import { BusinessInterestForm } from "@/app/_components/BusinessInterestForm";
import { SectionIcon } from "@/app/_components/SectionGrid";
import { ppDisplay, ppSans } from "@/app/fonts";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { listOpenNowBusinesses, type OrganizationDirectoryEntry } from "@/db/organizations";
import { withOneRetry } from "@/db/supabase";
import { industryBySlug } from "@/lib/industries";
import { isInterestCategory, NOT_LISTED_CATEGORY } from "@/lib/interestCategories";
import { fullNavTree, industryTree } from "@/lib/navSections";
import "@/app/_components/seo/seo.css";
import "@/app/phase1.css";

export const revalidate = 300;

type Params = { params: Promise<{ slug: string }> };

// The live businesses in this industry that have no section page on
// portpassbahamas.com: a business on its own domain (Bahamas Weddings By The
// Sea). Never the demo (listOpenNowBusinesses leaves it out).
async function businessesIn(section: string | null): Promise<OrganizationDirectoryEntry[]> {
  if (!section) return [];
  const all = await withOneRetry(() => listOpenNowBusinesses()).catch((): OrganizationDirectoryEntry[] => []);
  return all.filter((business) => business.primaryCategory === section);
}

export async function generateMetadata({ params }: Params) {
  const industry = industryBySlug((await params).slug);
  if (!industry) return {};
  const businesses = await businessesIn(industry.section);
  return {
    title: `${industry.name} | PortPass Bahamas`,
    description: businesses.length ? `${industry.name} businesses you can book on PortPass in The Bahamas.` : `Be the first ${industry.name.toLowerCase()} business on PortPass.`,
    // An industry with nothing to book is not a page for search results.
    robots: businesses.length ? undefined : { index: false, follow: true },
  };
}

// An industry with a live section opens that section; one with a live
// business on its own domain lists it; any other says "Be the first", with
// a short form (Adon's fix 2: the /sports-fitness layout, no sample
// listings). Nothing listed here is made up.
export default async function IndustryPage({ params }: Params) {
  const industry = industryBySlug((await params).slug);
  if (!industry) notFound();
  const entry = industryTree(await fullNavTree().catch(() => [])).find((item) => item.slug === industry.slug);
  if (entry && !entry.href.startsWith("/industries/")) redirect(entry.href);
  const businesses = await businessesIn(industry.section);
  const lower = industry.name.toLowerCase();

  return (
    <main className={`tpl-page category-page industry-page ${ppDisplay.variable} ${ppSans.variable}`}>
      <SiteHeader breadcrumb={[{ label: "Browse by industry", href: "/industries" }, { label: industry.name, href: `/industries/${industry.slug}` }]} tide />
      <section className="category-hero category-hero-plain">
        <div className="category-hero-inner">
          <span className="category-hero-eyebrow">
            <span className="category-hero-icon" aria-hidden="true"><SectionIcon slug={industry.section ?? industry.slug} /></span>
            {industry.name}
          </span>
          <h1>{businesses.length > 0 ? `${industry.name} in The Bahamas.` : `Be the first ${lower} business on PortPass`}</h1>
          <p>{businesses.length > 0 ? industry.helper : "Tell us about your business and we'll set up your page."}</p>
        </div>
      </section>
      {businesses.length > 0 ? (
        <>
          <div className="search-body">
            <ul className="search-list">
              {businesses.map((business) => (
                <li key={business.slug}>
                  <a href={business.customDomain ? `https://${business.customDomain}/` : directoryHref(business.slug, business.primaryCategory)}>
                    <BusinessLogo logoUrl={business.logoUrl} name={business.name} brand={business.brandColor ?? DEFAULT_BRAND} size="sm" />
                    <span><b>{business.name}</b>{business.oneLiner && <small>{business.oneLiner}</small>}</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="search-none">Run a {lower} business? <Link href="/apply">Book a free First Look</Link>.</p>
          </div>
        </>
      ) : (
        <section className="category-notify" id="tell-us">
          <div className="form-intro">
            <div className="eyebrow"><span className="eyebrow-dot" />Run a {lower} business?</div>
            <h2>Tell us about your business.</h2>
          </div>
          <BusinessInterestForm category={isInterestCategory(industry.slug) ? industry.slug : NOT_LISTED_CATEGORY} industryName={industry.name} />
          <p className="industry-first-look"><Link href="/apply">Book a free First Look <span aria-hidden="true">→</span></Link></p>
        </section>
      )}
      <SiteFooter tide />
    </main>
  );
}
