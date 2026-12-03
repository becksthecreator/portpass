import Link from "next/link";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { getSession } from "@/lib/auth/session";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Set a new password | PortPass Bahamas",
  robots: { index: false, follow: false },
};

// Where a "Forgot password?" link lands, once /api/auth/confirm has signed
// the person in with it. Also how an account made with emailed codes sets
// its first password.
export default async function ResetPasswordPage() {
  const session = await getSession();
  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "Set a new password", href: "/reset-password" }]} />
      {session ? (
        <ResetPasswordForm email={session.email ?? null} />
      ) : (
        <div className="auth-card">
          <div className="eyebrow"><span className="eyebrow-dot" />Set a new password</div>
          <h1>This link has run out.</h1>
          <p className="auth-lead">Links to set a password work once and only for a short time. Ask for a new one and open the newest email.</p>
          <div className="auth-actions">
            <Link className="primary-button" href="/login?forgot=1">Send me a new link →</Link>
          </div>
        </div>
      )}
      <SiteFooter />
    </main>
  );
}
