import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { PORTPASS_PHONE_DISPLAY, PORTPASS_PHONE_E164, PORTPASS_SUPPORT_EMAIL, PORTPASS_WHATSAPP_URL } from "@/lib/contact";

const TITLE = "Contact | PortPass Bahamas";
const DESCRIPTION = "Get in touch with PortPass Bahamas.";

// ISR: the header now shows live counts from the database, so a static page
// regenerates every five minutes rather than only at deploy time.
export const revalidate = 300;

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "PortPass Bahamas", title: TITLE, description: DESCRIPTION, url: "https://portpassbahamas.com/contact" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function ContactPage() {
  return (
    <main className="form-page">
      <SiteHeader breadcrumb={[{ label: "Contact", href: "/contact" }]} />
      <section className="form-intro">
        <div className="eyebrow"><span className="eyebrow-dot" />Contact</div>
        <h1>Talk to us.</h1>
        <p>Questions about a booking, or about putting your business on PortPass? Reach us here.</p>
      </section>
      <article className="legal-body">
        <h2>General enquiries</h2>
        <p>
          Email: <a href={`mailto:${PORTPASS_SUPPORT_EMAIL}`}>{PORTPASS_SUPPORT_EMAIL}</a><br />
          Phone: <a href={`tel:${PORTPASS_PHONE_E164}`}>{PORTPASS_PHONE_DISPLAY}</a><br />
          WhatsApp: <a href={PORTPASS_WHATSAPP_URL} target="_blank" rel="noopener noreferrer">Message us ↗</a>
        </p>

        <h2>Booking a specific business</h2>
        <p>If your question is about a booking you made, the business&rsquo;s own page has the fastest way to reach them directly.</p>

        <h2>Listing your business</h2>
        <p>If you run a Bahamian business, start on our <a href="/business">For business page</a>. It explains what we do and books your free First Look.</p>

        <h2>Where we&rsquo;re based</h2>
        <p>PortPass Bahamas Technologies, Nassau, The Bahamas.</p>
      </article>
      <SiteFooter />
    </main>
  );
}
