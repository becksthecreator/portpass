// @public-route: how PortPass is priced.
//
// 19 Nov 2026 (Antonio): no list prices. "It should depend on the business
// or company we are helping", so the price is set per business after the
// free first look, and no figure appears here until Business Ops' pricing
// framework is approved. The steps use Business Ops' words: diagnose, fix,
// run. The plan tables (pricing_plans, the Prices screen, BillingScope,
// CompareTable) are untouched and still drive invoicing; this page just
// no longer lists them.
//
// Website check (3 Dec, Bex): "keep our prices as quotes only". No list
// prices, no share of revenue or commission anywhere, and plain cards in
// place of the ticket stubs.
import type { Metadata } from "next";
import Link from "next/link";
import { ppDisplay, ppSans } from "@/app/fonts";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { PageTransition } from "@/app/_components/motion/PageTransition";
import { portpassWhatsAppUrl } from "@/lib/contact";
import { jsonLdString } from "@/lib/seo/jsonLd";

const SITE_URL = "https://portpassbahamas.com";
const TITLE = "PortPass pricing: quoted for your business, the first look is free";
const SUB = "Every business is different, so we quote after the free first look, once we know what needs fixing. Quotes are in Bahamian dollars.";
const WHATSAPP_HREF = portpassWhatsAppUrl("Hi PortPass, I'd like a free first look at my business");
const APPLY_HREF = "/apply?utm_source=pricing";

export const metadata: Metadata = {
  title: TITLE,
  description: SUB,
  alternates: { canonical: `${SITE_URL}/pricing` },
  openGraph: { type: "website", siteName: "PortPass Bahamas", title: TITLE, description: SUB, url: `${SITE_URL}/pricing` },
  twitter: { card: "summary_large_image", title: TITLE, description: SUB },
};

const STEPS: { step: string; name: string; price: string; text: string }[] = [
  { step: "Diagnose", name: "We look", price: "Free", text: "In about 30 minutes, at your business or on a call, we find where your time, money and customers leak, and why earlier fixes didn't stick. You get a short written plan. No charge, and nothing to sign." },
  { step: "Fix", name: "We fix", price: "Quoted", text: "If you want us to fix it, we quote the set-up for your business before we start: PortPass set up for you, your website and marketing where you need them, and your staff shown how to use it." },
  { step: "Run", name: "We run it with you", price: "Monthly", text: "We keep it running and send you an update every week, for a monthly fee. We agree the amount before we start." },
];

const FAQS: { q: string; a: string }[] = [
  { q: "How do you price it?", a: "We quote each business after the first look. A gym, a salon and a summer camp need different things, so the quote covers what yours needs and nothing else." },
  { q: "Is the first look really free?", a: "Yes. In about 30 minutes, at your business or on a call, we look at how the business runs and give you a short written plan. You owe nothing, and you can keep the plan whether or not you work with us." },
  { q: "Do you take a cut of my payments?", a: "No. Your customers pay you directly, and PortPass never holds your money. We invoice you for our work separately." },
  { q: "Can customers pay by card?", a: "Card payments are not available yet. Cash and bank transfer work today, paid straight to you." },
];

export default function PricingPage() {
  return (
    <PageTransition>
    <main className={`home-theme pricing-page ${ppDisplay.variable} ${ppSans.variable}`}>
      <SiteHeader breadcrumb={[{ label: "For business", href: "/business" }, { label: "Pricing", href: "/pricing" }]} tide />

      <section className="pricing-hero">
        <span className="home-eyebrow">Pricing</span>
        <h1>Quoted for your business. <strong>First look free.</strong></h1>
        <p>{SUB}</p>
      </section>

      {/* The three steps, one label each; the last line is each step's
          price status, never a price. */}
      <section className="pricing-cards" aria-label="Diagnose, fix, run">
        {STEPS.map((s, i) => (
          <article key={s.step} className="biz-step pricing-step">
            <span aria-hidden="true">{i + 1}</span>
            <h2>{s.step}: {s.name}</h2>
            <p>{s.text}</p>
            <strong className="pricing-step-status">{s.price}</strong>
            {i === 0 && <Link className="home-button pricing-ticket-cta" href={APPLY_HREF} data-still="">Book a free First Look</Link>}
          </article>
        ))}
      </section>

      <section className="pricing-who" aria-labelledby="who-h">
        <div className="pricing-who-inner">
          <h2 id="who-h">Who pays what</h2>
          <ul>
            <li>Customers browse and book for free.</li>
            <li><strong>Your customers pay you directly</strong>: cash and bank transfer work today. Card payments are not available yet. PortPass never holds your money.</li>
            <li>We invoice you for our work, separately. We never take our fee out of your customers&rsquo; payments.</li>
          </ul>
        </div>
      </section>

      <section className="pricing-faq" aria-labelledby="faq-h">
        <h2 id="faq-h">Questions</h2>
        {FAQS.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdString({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: FAQS.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
            }),
          }}
        />
      </section>

      <section className="home-business pricing-cta">
        <div>
          <span className="home-eyebrow">Start with a look</span>
          <h2>Tell us what&rsquo;s been stuck.</h2>
          <p>Send the basics on WhatsApp or through the form. One of us replies and books your free first look.</p>
        </div>
        <div className="biz-actions">
          <Link className="home-button" href={APPLY_HREF}>Book a free first look</Link>
          <a className="home-button home-button-light" href={WHATSAPP_HREF} target="_blank" rel="noopener noreferrer">WhatsApp us</a>
        </div>
      </section>

      <SiteFooter tide />
    </main>
    </PageTransition>
  );
}
