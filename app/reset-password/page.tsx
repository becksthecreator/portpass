import Link from "next/link";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { safeNext } from "@/lib/auth/next";
import { hasFreshInboxProof, secondStepHref, secondStepPending } from "@/lib/auth/password";
import { createAuthClient } from "@/lib/auth/server";
import { getSession } from "@/lib/auth/session";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Set a password | PortPass Bahamas",
  robots: { index: false, follow: false },
};

// Two doors onto one form (normal sign-in brief):
// * ?new=1 -- "Choose a password for your account", right after a new
//   account's email is confirmed (lib/auth/routing.ts afterFirstConfirmation).
//   Nobody chooses a password before proving they own the inbox.
// * otherwise -- "Choose a new password", where a reset link lands once
//   /confirm has signed the person in.
// Signed out (an old link, a different browser), it says so and points back.
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ new?: string; next?: string }> }) {
  const { new: isNew, next: rawNext } = await searchParams;
  const choosing = isNew === "1";
  const next = safeNext(rawNext, "") || null;
  const session = await getSession();
  // A change needs fresh proof (the update route checks it again): without a
  // reset link, code or confirmation in the last 15 minutes, the form asks
  // for the current password too.
  // An account with two-step login enters its code first (the update route
  // checks it again), then comes back here: a reset link's session hasn't.
  let fresh = false;
  let secondStep = false;
  if (session) {
    try {
      const client = await createAuthClient();
      const [{ data }, { data: aal }] = await Promise.all([client.auth.getClaims(), client.auth.mfa.getAuthenticatorAssuranceLevel()]);
      fresh = hasFreshInboxProof(data?.claims?.amr, Math.floor(Date.now() / 1000));
      secondStep = secondStepPending(aal);
    } catch {
      fresh = false;
    }
  }
  const returnTo = `/reset-password${choosing ? `?new=1${next ? `&next=${encodeURIComponent(next)}` : ""}` : next ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={choosing ? [{ label: "Your account", href: "/account" }, { label: "Password", href: "/reset-password?new=1" }] : [{ label: "Sign in", href: "/login" }, { label: "New password", href: "/reset-password" }]} />
      {session ? (
        <ResetPasswordForm email={session.email ?? ""} choosing={choosing} next={next} needsCurrent={!fresh} secondStepHref={secondStep ? secondStepHref(returnTo) : null} />
      ) : (
        <div className="auth-card">
          <div className="eyebrow"><span className="eyebrow-dot" />{choosing ? "Choose a password" : "Set a new password"}</div>
          <h1>This link has expired.</h1>
          <p className="auth-lead">{choosing ? "Use “Forgot password?” on the sign-in page to choose one." : "Reset links work once and expire after a while. Ask for a new one from the sign-in page."}</p>
          <div className="auth-actions">
            <Link className="primary-button" href="/login">Back to sign in →</Link>
          </div>
        </div>
      )}
      <SiteFooter />
    </main>
  );
}
