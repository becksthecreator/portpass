import Link from "next/link";
import { BusinessLogo } from "@/app/_components/blocks/BusinessLogo";
import { DEFAULT_BRAND } from "@/app/_components/blocks/brand";
import { categoryLabel } from "@/app/_components/blocks/categoryLabel";
import { directoryHref } from "@/app/_components/blocks/directoryHref";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { ppDisplay, ppSans } from "@/app/fonts";
import { listPublishedOrganizations, type OrganizationDirectoryEntry } from "@/db/organizations";
import { withOneRetry } from "@/db/supabase";
import { industriesMatching } from "@/lib/industries";
import { fullNavTree, industryTree, onlyLive } from "@/lib/navSections";
import { matchesQuery, rankMatches, searchTerms } from "@/lib/seo/search";
import { listPublishedGuides } from "@/db/guides";
import "@/app/_components/seo/seo.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Search | PortPass Bahamas",
  description: "Search the businesses you can book on PortPass in Nassau and The Bahamas.",
  // A results page is never a page of its own in search results.
  robots: { index: false, follow: true },
};

// Search across what is live on PortPass (brief 11: the homepage's
// structured data points search engines here). Businesses by name, what
// they do, their section and subsection and where they are; sections and
// subsections by name. Nothing personal is searched and nothing typed here
// is stored.
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 80) : "";
  const terms = searchTerms(query);
  const [published, allSections, guides] = await Promise.all([
    withOneRetry(() => listPublishedOrganizations()).catch((): OrganizationDirectoryEntry[] => []),
    fullNavTree().catch(() => []),
    listPublishedGuides(),
  ]);
  // A business whose section is hidden (Admin -> Sections) is not on
  // PortPass's search either: since 19 Oct 2026 only sports, fitness and
  // gyms are shown, and Bahamas Weddings By The Sea stays published only so
  // its own domain can render it.
  // Sections and subsections offered as results are only those with a live
  // business (lib/navSections.ts onlyLive).
  const tree = onlyLive(allSections);
  const shownSections = new Set(allSections.map((section) => section.slug));
  const businesses = published.filter((business) => !business.primaryCategory || shownSections.has(business.primaryCategory));
  const subsectionName = new Map(allSections.flatMap((section) => section.subsections.map((sub) => [sub.slug, sub.name] as const)));
  const places = (business: OrganizationDirectoryEntry) => [business.area, business.island, !business.island || /new providence/i.test(business.island) ? "Nassau New Providence" : null];
  const ranked = rankMatches(terms, businesses, (business) => [business.name, business.oneLiner, categoryLabel(business.primaryCategory), business.subcategory ? (subsectionName.get(business.subcategory) ?? null) : null, ...places(business)]);
  const businessHits = ranked.items;
  const guideHits = terms.length ? guides.filter((guide) => matchesQuery(terms, [guide.title, guide.description])) : [];
  // Industries (8 Dec 2026) by name or by the words people use ("wedding"
  // finds Events & weddings), each to its section or its own page; then
  // live subsections by name.
  const industryHref = new Map(industryTree(allSections).map((industry) => [industry.slug, industry.href]));
  const industryHits = industriesMatching(terms).map((industry) => ({ label: industry.name, href: industryHref.get(industry.slug) ?? `/industries/${industry.slug}` }));
  const subsections = tree.flatMap((section) => section.subsections.map((sub) => ({ label: `${sub.name} · ${section.name}`, name: sub.name, href: sub.href })));
  const subsectionHits = terms.length ? subsections.filter((sub) => matchesQuery(terms, [sub.name])) : [];
  const sectionHits = [...industryHits, ...subsectionHits.filter((sub) => !industryHits.some((hit) => hit.href === sub.href))];

  return (
    <main className={`tpl-page search-page ${ppDisplay.variable} ${ppSans.variable}`}>
      <SiteHeader breadcrumb={[{ label: "Search", href: "/search" }]} />
      <div className="search-body">
        <h1>Search PortPass</h1>
        <form className="search-form" action="/search" method="get" role="search">
          <label htmlFor="search-q" className="search-label">What are you looking for?</label>
          <div className="search-row">
            <input id="search-q" name="q" type="search" defaultValue={query} maxLength={80} placeholder="Kids football, swim lessons, personal trainer…" autoComplete="off" />
            <button className="home-button" type="submit">Search</button>
          </div>
        </form>

        {terms.length > 0 && (
          <div className="search-results" aria-live="polite">
            {sectionHits.length > 0 && (
              <section aria-labelledby="search-sections">
                <h2 id="search-sections">Browse by industry</h2>
                <ul className="search-sections">
                  {sectionHits.map((section) => <li key={section.href}><Link href={section.href}>{section.label} →</Link></li>)}
                </ul>
              </section>
            )}
            {guideHits.length > 0 && (
              <section aria-labelledby="search-guides">
                <h2 id="search-guides">Guides</h2>
                <ul className="search-sections">
                  {guideHits.map((guide) => <li key={guide.slug}><Link href={`/guides/${guide.slug}`}>{guide.title} →</Link></li>)}
                </ul>
              </section>
            )}
            <section aria-labelledby="search-businesses">
              <h2 id="search-businesses">{businessHits.length === 0 ? `Nothing on PortPass matches “${query}” yet` : !ranked.exact ? `Nothing matches every word of “${query}”. Closest:` : `${businessHits.length} ${businessHits.length === 1 ? "business" : "businesses"}`}</h2>
              {businessHits.length > 0 ? (
                <ul className="search-list">
                  {businessHits.map((business) => (
                    <li key={business.slug}>
                      <Link href={directoryHref(business.slug, business.primaryCategory)}>
                        <BusinessLogo logoUrl={business.logoUrl} name={business.name} brand={business.brandColor ?? DEFAULT_BRAND} size="sm" />
                        <span><b>{business.name}</b><small>{[categoryLabel(business.primaryCategory), business.oneLiner].filter(Boolean).join(" · ")}</small></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="search-none">PortPass adds businesses every week. <Link href="/industries">Browse by industry</Link>, or <Link href="/tell-us">tell us what you&rsquo;re looking for</Link> and we&rsquo;ll let you know when it&rsquo;s here.</p>
              )}
            </section>
          </div>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
