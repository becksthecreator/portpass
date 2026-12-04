import { headers } from "next/headers";
import type { MetadataRoute } from "next";
import { listSections } from "@/db/categories";
import { listSectionBusinesses, liveCountsByCategory } from "@/db/organizations";
import { directoryHref } from "@/app/_components/blocks/directoryHref";
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from "@/lib/legal";
import { listPublishedGuides } from "@/db/guides";
import { PERKS } from "@/lib/hiddenFeatures";

const PLATFORM_HOST = "portpassbahamas.com";

// A business's own domain gets its own minimal sitemap (just its home
// page today -- there's nothing else on that domain yet to list). The
// platform's sitemap lists the fixed pages, every section and subcategory
// with something to book, and every live business page -- all from the
// categories table and organization_categories, the same source the nav
// and the section pages read.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = (await headers()).get("host")?.replace(/^www\./, "").toLowerCase();

  if (host && host !== PLATFORM_HOST && !host.endsWith(".vercel.app")) {
    const own: MetadataRoute.Sitemap = [{ url: `https://${host}/` }];
    // The wedding planner is the booking page on Bahamas Weddings By The Sea's domain.
    if (host === "bahamasweddingsbythesea.com") own.push({ url: `https://${host}/weddings/bahamas-weddings-by-the-sea/plan` });
    return own;
  }

  // lastmod is given only where it is known (brief 11, 5): a business's
  // page from when its details last changed, a section from its newest
  // business, the legal pages from their version. A page whose date
  // isn't tracked carries none, rather than "now" on every request.
  const entries: MetadataRoute.Sitemap = [
    { url: `https://${PLATFORM_HOST}/` },
    { url: `https://${PLATFORM_HOST}/business` },
    { url: `https://${PLATFORM_HOST}/pricing` },
    { url: `https://${PLATFORM_HOST}/apply` },
    { url: `https://${PLATFORM_HOST}/about` },
    { url: `https://${PLATFORM_HOST}/contact` },
    { url: `https://${PLATFORM_HOST}/app` },
    // Member perks only while switched on (lib/hiddenFeatures.ts).
    ...(PERKS ? [{ url: `https://${PLATFORM_HOST}/perks` }] : []),
    { url: `https://${PLATFORM_HOST}/privacy`, lastModified: new Date(`${PRIVACY_POLICY.updated}T12:00:00Z`) },
    { url: `https://${PLATFORM_HOST}/terms`, lastModified: new Date(`${TERMS_OF_SERVICE.updated}T12:00:00Z`) },
  ];
  const newest = (dates: Array<string | null>): Date | undefined => {
    const times = dates.filter((d): d is string => Boolean(d)).map((d) => new Date(d).getTime()).filter((t) => !Number.isNaN(t));
    return times.length ? new Date(Math.max(...times)) : undefined;
  };

  // Published guides only (listPublishedGuides shows none on a failed read).
  const guides = await listPublishedGuides();
  if (guides.length) {
    entries.push({ url: `https://${PLATFORM_HOST}/guides`, lastModified: new Date(Math.max(...guides.map((guide) => new Date(guide.updatedAt).getTime()))) });
    for (const guide of guides) entries.push({ url: `https://${PLATFORM_HOST}/guides/${guide.slug}`, lastModified: new Date(guide.updatedAt) });
  }

  // PortPass Market was removed (Dec 2026; /market redirects home), and
  // the Shop, Member Pass and Perks are switched off, so none is listed.

  try {
    const [sections, live] = await Promise.all([listSections(), liveCountsByCategory()]);
    // Indexable means "has something to book": a section or subcategory
    // with no live business is a coming-soon page (noindex, see
    // app/[category]) and stays out of the sitemap. The coming-soon
    // *threshold* only drives the on-page label, not indexing.
    const seen = new Set<string>();
    for (const section of sections) {
      // A business listed under two sections has one page (its primary
      // section's), so it is listed once.
      const businesses = (await listSectionBusinesses(section.slug).catch(() => [])).filter((business) => business.isPublished);
      if ((live.get(section.slug) ?? 0) > 0) entries.push({ url: `https://${PLATFORM_HOST}/${section.slug}`, lastModified: newest(businesses.map((b) => b.updatedAt)) });
      for (const sub of section.subcategories) {
        if ((live.get(sub.slug) ?? 0) === 0) continue;
        // The same list the subsection's page shows (organization_categories
        // as well as a business's own subsection).
        const inSub = (await listSectionBusinesses(section.slug, sub.slug).catch(() => [])).filter((b) => b.isPublished);
        entries.push({ url: `https://${PLATFORM_HOST}/${section.slug}/${sub.slug}`, lastModified: newest(inSub.map((b) => b.updatedAt)) });
      }
      for (const business of businesses) {
        // Futprep's page sends families to its own site (lib/futprepOffSite.ts).
        if (seen.has(business.slug) || business.slug === "futprep") continue;
        seen.add(business.slug);
        entries.push({ url: `https://${PLATFORM_HOST}${directoryHref(business.slug, business.primaryCategory)}`, lastModified: newest([business.updatedAt]) });
      }
    }
    // Futprep's programme pages are off PortPass for now (they redirect to
    // Futprep's own site, lib/futprepOffSite.ts), so none is listed.
  } catch {
    // No database (or a hiccup): the fixed pages are still better than an
    // empty sitemap.
    entries.push({ url: `https://${PLATFORM_HOST}/sports-fitness` });
  }

  return entries;
}
