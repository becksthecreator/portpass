// @public-route: "Browse by industry" (8 Dec 2026), all 16 industries.
import Link from "next/link";
import { InterestForm } from "@/app/_components/InterestForm";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { NOT_LISTED_CATEGORY } from "@/lib/interestCategories";
import { getIndustryNav } from "@/lib/navSections";
import "@/app/_components/seo/seo.css";

export const revalidate = 300;

export const metadata = {
  title: "Browse by industry | PortPass Bahamas",
  description: "Every industry on PortPass, from sports and fitness to tours, food and home services. Book Bahamian businesses directly.",
};

// The 16 industries, open ones first; then "Your industry isn't listed?",
// a few words in a text box, filed as interest (Admin sees it with the rest).
export default async function IndustriesPage() {
  const industries = await getIndustryNav();
  const ordered = [...industries.filter((industry) => industry.live !== 0), ...industries.filter((industry) => industry.live === 0)];

  return (
    <main className="form-page">
      <SiteHeader breadcrumb={[{ label: "Browse by industry", href: "/industries" }]} />
      <section className="form-intro">
        <div className="eyebrow"><span className="eyebrow-dot" />PortPass</div>
        <h1>Browse by industry</h1>
        <p>Bahamian businesses you can book directly. An industry with nobody on it yet says so: be the first.</p>
      </section>
      <div className="search-body">
        <ul className="search-sections industry-list">
          {ordered.map((industry) => (
            <li key={industry.slug}>
              <Link href={industry.href}>{industry.name}{industry.live !== 0 ? <small> · Open now</small> : <small> · Be the first</small>} →</Link>
            </li>
          ))}
        </ul>
      </div>
      <section className="form-intro" id="not-listed">
        <h2>Your industry isn&rsquo;t listed?</h2>
        <p>Tell us what it is. A founder reads every one.</p>
      </section>
      <InterestForm category={NOT_LISTED_CATEGORY} placeholder="Your industry" defaultNote="" submitLabel="Tell us" doneText="Thanks. We'll be in touch." />
      <SiteFooter />
    </main>
  );
}
