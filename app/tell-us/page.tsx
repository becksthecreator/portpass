// @public-route: "Tell us what you need", linked from the homepage's "Coming next" row.
import { InterestForm, type InterestChoice } from "@/app/_components/InterestForm";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { NOT_LISTED_CATEGORY } from "@/lib/interestCategories";
import { getIndustryNav } from "@/lib/navSections";

export const revalidate = 300;

export const metadata = {
  title: "Tell us what you need | PortPass Bahamas",
  description: "Looking for something in Nassau that isn't on PortPass yet? Tell us and we'll let you know when it opens.",
  // A form, not a page to find in search results.
  robots: { index: false, follow: true },
};

// One form for every industry (brief 18, A1; the 16 industries, 8 Dec
// 2026): pick the industry, say what you're looking for. It is saved with
// the same interest submissions the section pages collect, filed under the
// industry, so it shows in the same list.
export default async function TellUsPage() {
  const industries = await getIndustryNav();
  // Industries with nobody on them yet come first: they are what the link is for.
  const ordered = [...industries.filter((industry) => industry.live === 0), ...industries.filter((industry) => industry.live !== 0)];
  const choices: InterestChoice[] = [...ordered.map((industry) => ({ label: industry.name, category: industry.slug })), { label: "My industry isn't listed", category: NOT_LISTED_CATEGORY }];

  return (
    <main className="form-page">
      <SiteHeader breadcrumb={[{ label: "Tell us what you need", href: "/tell-us" }]} />
      <section className="form-intro">
        <div className="eyebrow"><span className="eyebrow-dot" />Coming next</div>
        <h1>Tell us what you need.</h1>
        <p>More of The Bahamas is joining PortPass every week. Say what you&rsquo;re looking for and we&rsquo;ll let you know when it opens. We&rsquo;ll only contact you about this.</p>
      </section>
      <InterestForm category={NOT_LISTED_CATEGORY} choices={choices} placeholder="What would you book? (optional)" />
      <SiteFooter />
    </main>
  );
}
