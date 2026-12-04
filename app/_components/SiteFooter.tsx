import Link from "next/link";
import { PORTPASS_PHONE_DISPLAY, PORTPASS_PHONE_E164, PORTPASS_SUPPORT_EMAIL } from "@/lib/contact";
import { getNavSections } from "@/lib/navSections";
import { SECTIONS } from "@/lib/sections";
import { SHOP_PUBLIC } from "@/lib/hiddenFeatures";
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
  const [categoryLinks, guides] = await Promise.all([getNavSections(), listPublishedGuides()]);
  // Every other kind of business, named as plain text (pre-ads audit, 24
  // Nov): a hidden section's page is a 404 or a redirect, so these are not
  // links. Each becomes a link above as soon as it is un-hidden in Admin.
  const live = new Set(categoryLinks.map((link) => link.href));
  // Shop Bahamian is not named while the Shop is switched off (lib/hiddenFeatures.ts).
  const soon = SECTIONS.filter((s) => !live.has(s.href) && (SHOP_PUBLIC || s.slug !== "shop")).map((s) => s.name);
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
        <nav className="site-shell-footer-categories" aria-label="Sections">
          {categoryLinks.map((link) => <Link key={link.href} href={link.href} transitionTypes={types}>{link.label}</Link>)}
          {soon.length > 0 && (
            <p className="site-shell-footer-soon">Opening to every kind of business: {soon.join(" · ")}. <Link href="/apply">List yours →</Link></p>
          )}
        </nav>
      </div>
      <p className="site-shell-footer-prices">{PRICE_CURRENCY_LINE}</p>
      <div className="site-shell-footer-legal">
        <nav aria-label="More">
          <Link href="/login">Sign in</Link>
          <Link href="/signup">Create an account</Link>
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
