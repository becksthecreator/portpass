import Link from "next/link";
import { SignOutButton } from "@/app/_components/auth/SignOutButton";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { maskEmail } from "@/lib/auth/password";
import { getSession } from "@/lib/auth/session";
import { ConfirmButton } from "./ConfirmButton";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Continue | PortPass Bahamas",
  robots: { index: false, follow: false },
};

// Where the "Confirm your email" and "Reset your password" links open
// (security review of #311). Opening the page uses nothing up: the link is
// only proven when the person taps Continue, so a mail scanner fetching it,
// or another site sending someone here, can't sign anyone in. The address
// isn't shown: it isn't known until the link is used, and putting it in
// the link would put it in server logs.
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; signed_in?: string }> }) {
  const { token_hash: tokenHash, type, signed_in: signedInFlag } = await searchParams;
  const session = await getSession();
  const recovery = type === "recovery";

  let body;
  if (session || signedInFlag === "1") {
    body = (
      <>
        <h1>You&rsquo;re signed in as someone else.</h1>
        <p className="auth-lead">{session ? <>This browser is signed in as <strong>{maskEmail(session.email)}</strong>. </> : null}Sign out first, then open the link from your email again.</p>
        <div className="auth-actions"><SignOutButton className="primary-button" /></div>
      </>
    );
  } else if (!tokenHash || !type) {
    body = (
      <>
        <h1>That link didn&rsquo;t work.</h1>
        <p className="auth-lead">Open the newest email from PortPass, or ask for a new link from the sign-in page.</p>
        <div className="auth-actions"><Link className="primary-button" href="/login">Go to sign in →</Link></div>
      </>
    );
  } else {
    body = (
      <>
        <h1>{recovery ? "Reset your password." : "Confirm it’s you."}</h1>
        <p className="auth-lead">{recovery ? "Tap Continue, then choose a new password." : "Tap Continue to confirm your email and sign in."}</p>
        <ConfirmButton tokenHash={tokenHash.slice(0, 200)} type={type.slice(0, 20)} />
      </>
    );
  }

  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "Sign in", href: "/login" }, { label: "Continue", href: "/confirm" }]} />
      <div className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" />{recovery ? "Forgot password" : "Your PortPass account"}</div>
        {body}
      </div>
      <SiteFooter />
    </main>
  );
}
