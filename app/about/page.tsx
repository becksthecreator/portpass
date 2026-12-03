import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { PageTransition } from "@/app/_components/motion/PageTransition";
import { PORTPASS_PHONE_DISPLAY, PORTPASS_PHONE_E164, PORTPASS_SUPPORT_EMAIL } from "@/lib/contact";

const TITLE = "About | PortPass Bahamas";
const DESCRIPTION = "PortPass Bahamas Technologies is a Bahamian tech company. Our first product gives a business a booking page and a record of every payment.";

// ISR: the header now shows live counts from the database, so a static page
// regenerates every five minutes rather than only at deploy time.
export const revalidate = 300;

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: { type: "website", siteName: "PortPass Bahamas", title: TITLE, description: DESCRIPTION, url: "https://portpassbahamas.com/about" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function AboutPage() {
  return (
    <PageTransition>
    <main className="form-page about-page">
      <SiteHeader breadcrumb={[{ label: "About", href: "/about" }]} tide />
      <section className="form-intro">
        <div className="eyebrow"><span className="eyebrow-dot" />About</div>
        <h1>A new set of eyes for Bahamian businesses.</h1>
        <p>PortPass Bahamas Technologies is a tech company in Nassau. We build software for businesses of every kind, and we look at how each one runs before we build anything for it.</p>
      </section>
      <article className="legal-body">
        <h2>What we make</h2>
        <p>Our first product is the booking page you see on this site. A business lists what it offers, with real prices. Customers book online and pay the business directly, by cash or bank transfer. The business marks each payment, so its records stay straight. Card payments are not available yet.</p>
        <p>Before we set anything up, we do a free First Look: about 30 minutes at your business or on a call, to see where time, money and customers slip away. Then we fix what we can and keep an eye on it with you.</p>

        <h2>Who&rsquo;s live today</h2>
        <p>We&rsquo;re early. Two businesses run on PortPass today: Futprep Athletics, a kids&rsquo; football academy in Lyford Cay, and Bahamas Weddings by the Sea in Nassau.</p>

        <h2>Where we&rsquo;re based</h2>
        <p>PortPass Bahamas Technologies is based in Nassau, The Bahamas.</p>

        <h2>Get in touch</h2>
        <p>
          Email: <a href={`mailto:${PORTPASS_SUPPORT_EMAIL}`}>{PORTPASS_SUPPORT_EMAIL}</a><br />
          Phone: <a href={`tel:${PORTPASS_PHONE_E164}`}>{PORTPASS_PHONE_DISPLAY}</a>
        </p>
      </article>
      <SiteFooter tide />
    </main>
    </PageTransition>
  );
}
