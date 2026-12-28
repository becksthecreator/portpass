import Link from "next/link";
import { notFound } from "next/navigation";
import { OrganizationTemplate } from "@/app/_components/blocks/OrganizationTemplate";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { bizDisplay, ppDisplay, ppSans } from "@/app/fonts";
import { getBusinessBySlug } from "@/db/business";
import { getOrganizationListingForPreview } from "@/db/organizations";
import { requireOrgRole } from "@/lib/auth/guards";
import { futprepOpenProgrammes, termPricesOf } from "@/db/futprepTermPrices";
import { classFactsOf, CLASSES_LAYOUT, isClassesLayout } from "@/lib/classesLayout";
import { termBadge, withTermPrices } from "@/lib/futprepTermPrices";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Preview | PortPass Bahamas",
  robots: { index: false, follow: false },
};

// The public template, rendered for the people allowed to see the draft.
// Offerings without a price don't appear, exactly as they won't in public.
// `?layout=classes` shows the classes layout before the business's row is
// switched to it, so a draft can be checked without a live change.
export default async function BusinessPreviewPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ layout?: string | string[] }> }) {
  const { slug } = await params;
  const { layout: asked } = await searchParams;
  await requireOrgRole({ slug }, "org_viewer", `/business/${slug}/preview`);
  const business = await getBusinessBySlug(slug);
  if (!business) notFound();
  const listing = await getOrganizationListingForPreview(business.id);
  if (!listing) notFound();
  const tryClasses = asked === CLASSES_LAYOUT;
  // The classes layout shows class prices from the open term, who each class
  // is for and the term badge, as the public page does.
  const open = tryClasses || isClassesLayout(listing.organization.identityLayout) ? await futprepOpenProgrammes(business.id) : null;
  const terms = open ? termPricesOf(open) : [];

  return (
    <div className={`${open ? ppDisplay.variable : bizDisplay.variable} ${ppSans.variable}`}>
      <SiteHeader breadcrumb={[{ label: "My business", href: `/business/${slug}` }, { label: "Preview", href: `/business/${slug}/preview` }]} />
      <div className="preview-banner" role="status">
        <strong>Preview:</strong> this is how your page will look. {business.isPublished ? "It's live." : "It isn't public yet."}{" "}
        <Link href={`/business/${slug}/settings`}>Edit</Link>
      </div>
      {open ? (
        <OrganizationTemplate listing={withTermPrices(listing, terms)} layout={CLASSES_LAYOUT} classFacts={classFactsOf(open)} badge={terms.length ? termBadge(terms) : null} />
      ) : (
        <OrganizationTemplate listing={listing} />
      )}
      <SiteFooter orgLine={`${business.name} · Booking and payments powered by PortPass`} />
    </div>
  );
}
