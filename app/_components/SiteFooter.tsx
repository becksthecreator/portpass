import Link from "next/link";
import { PORTPASS_PHONE_DISPLAY, PORTPASS_PHONE_E164, PORTPASS_SUPPORT_EMAIL } from "@/lib/contact";
import { getIndustryNav } from "@/lib/navSections";
import { listPublishedGuides } from "@/db/guides";
import { PRICE_CURRENCY_LINE } from "./blocks/format";

// The one footer every PortPass-branded page renders. An organization page
// appends its own credit line above this via the orgLine prop, but the
// company name, contact details, and legal links are always the same --
// no page should be missing any of them.
// `tide` (brief 22, M4): on a main public page the section links, Pricing
// and About carry the "tide" transition type (the Tide Wipe).
export async function SiteFooter({ orgLine, tide = false }: { orgLine?: string; tide?: boolean }) {
  const types = tide ? ["tide"] : undefined;
  // "Guides" appears only once a guide is published (brief 18, A5); a
  // failed read shows none.
  // Browse by industry (8 Dec 2026): all 16, each to its section or its
  // own page (lib/navSections.ts industryTree).
  const [industries, guides] = await Promise.all([getIndustryNav(), listPublishedGuides()]);
  return (
    <footer className="site-shell-footer">
      {orgLine && <p className="site-shell-footer-org">{orgLine}</p>}
      <div className="site-shell-footer-main">
        <div>
          <p className="site-shell-footer-name">PortPass Bahamas Technologies · Nassau, The Bahamas</p>
          <p className="site-shell-footer-contact">
            <a href={`mailto:${PORTPASS_SUPPORT_EMAIL}`}>{PORTPASS_SUPPORT_EMAIL}</a> · <a href={`tel:${PORTPASS_PHONE_E164}`}>{PORTPASS_PHONE_DISPLAY}</a>
          </p>
        </div>
        <nav className="site-shell-footer-categories" aria-label="Browse by industry">
          <h2 className="site-shell-footer-heading">Industries</h2>
          <ul className="site-shell-footer-industries">
            {industries.map((industry) => <li key={industry.slug}><Link href={industry.href} transitionTypes={types}>{industry.name}</Link></li>)}
          </ul>
          <p className="site-shell-footer-soon">Your industry isn&rsquo;t listed? <Link href="/industries#not-listed">Tell us →</Link></p>
        </nav>
      </div>
      <p className="site-shell-footer-prices">{PRICE_CURRENCY_LINE}</p>
      <div className="site-shell-footer-legal">
        <nav aria-label="More">
          <Link href="/login">Sign in</Link>
          <Link href="/signup">Create an account</Link>
          {/* Moved here from the home page's main button (11 Dec 2026). */}
          <Link href="/app">Add PortPass to your phone</Link>
          <Link href="/business">For business</Link>
          <Link href="/pricing" transitionTypes={types}>Pricing</Link>
          {guides.length > 0 && <Link href="/guides">Guides</Link>}
          <Link href="/about" transitionTypes={types}>About</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <span>© {new Date().getFullYear()} PortPass Bahamas Technologies</span>
      </div>
    </footer>
  );
}
