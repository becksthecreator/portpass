import Link from "next/link";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { requireSignedIn } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Welcome | PortPass Bahamas",
  robots: { index: false, follow: false },
};

// "Which one are you?", asked once the account exists rather than before
// (normal sign-in brief). A brand-new account that didn't come from a
// link saying which (?as=) lands here once (lib/auth/routing.ts). Nothing
// is saved by choosing: a business goes to setup, everyone else to their
// account, and either can find the other later.
export default async function WelcomePage() {
  await requireSignedIn("/welcome");
  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "Welcome", href: "/welcome" }]} />
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />Your account is ready</div>
        <h1>Welcome. Which one are you?</h1>
        <p className="auth-lead">Pick one to start. You can do the other any time.</p>
        <nav className="auth-doors" aria-label="Where to start">
          <Link className="auth-door" href="/account">
            <strong>I&rsquo;m booking or joining</strong>
            <span>Register a child, plan a wedding, book a session.</span>
          </Link>
          <Link className="auth-door" href="/business/setup">
            <strong>I run a business</strong>
            <span>Set up your business page and take bookings.</span>
          </Link>
        </nav>
      </div>
      <SiteFooter />
    </main>
  );
}
