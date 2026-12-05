import Link from "next/link";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { looksLikeUnsubscribeToken } from "@/lib/promotions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Unsubscribe | PortPass Bahamas",
  robots: { index: false, follow: false },
};

// The link at the foot of every offers-and-news email. No sign-in needed:
// one tap on the button stops them. Opening the page changes nothing, so a
// mail scanner following the link can't unsubscribe anyone by accident.
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string; done?: string; failed?: string }> }) {
  const { t, done, failed } = await searchParams;
  const token = typeof t === "string" ? t.slice(0, 64) : "";

  let body;
  if (done === "1") {
    body = (
      <>
        <h1>You&rsquo;re unsubscribed.</h1>
        <p className="auth-lead">PortPass won&rsquo;t send you offers or news by email. Emails about your bookings and classes still come.</p>
        <p className="auth-lead">Changed your mind? Switch it back on under Contact preferences on <Link href="/account">My account</Link>.</p>
      </>
    );
  } else if (failed === "1" || !looksLikeUnsubscribeToken(token)) {
    body = (
      <>
        <h1>That link didn&rsquo;t work.</h1>
        <p className="auth-lead">Use the link in the newest email from PortPass, or sign in and change it under Contact preferences on <Link href="/account">My account</Link>. You can also write to info@portpassbahamas.com and we&rsquo;ll take you off.</p>
      </>
    );
  } else {
    body = (
      <>
        <h1>Stop offers and news by email?</h1>
        <p className="auth-lead">One tap and PortPass stops sending you offers and news. Emails about your bookings and classes still come.</p>
        <form method="post" action="/api/promotions/unsubscribe" className="auth-actions">
          <input type="hidden" name="t" value={token} />
          <input type="hidden" name="from" value="page" />
          <button className="primary-button" type="submit">Unsubscribe</button>
        </form>
      </>
    );
  }

  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "Unsubscribe", href: "/unsubscribe" }]} />
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />Offers and news</div>
        {body}
      </div>
      <SiteFooter />
    </main>
  );
}
