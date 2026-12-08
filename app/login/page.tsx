import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm } from "@/app/_components/auth/AuthForm";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { phoneOtpEnabled } from "@/lib/auth/env";
import { googleSignInEnabled } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/next";
import { authNotice } from "@/lib/auth/password";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { getSession } from "@/lib/auth/session";
import { passwordSignUpReady } from "@/lib/auth/settings";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sign in | PortPass Bahamas",
  description: "Sign in to PortPass with your email and password, Google, or a code sent to your email.",
  robots: { index: false, follow: true },
};

// The one door (normal sign-in brief): "Sign in" with email and password,
// "New here? Create an account" switching in place, "Forgot password?",
// and no 6-digit code on the screen (Bex, 3 Dec); the code routes stay.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; email?: string }> }) {
  const { next: rawNext, error, email } = await searchParams;
  const next = safeNext(rawNext, "") || null;

  const session = await getSession();
  if (session) {
    const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
    redirect(resolveDestination(session, { next, lastChoice }));
  }

  const [googleOn, passwordSignUp] = await Promise.all([googleSignInEnabled(), passwordSignUpReady()]);
  const nextParam = next ? `&next=${encodeURIComponent(next)}` : "";
  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "Sign in", href: "/login" }]} />
      <AuthForm
        initialView="signin"
        next={next}
        googleLogin={googleOn ? `/api/auth/google?mode=login${nextParam}` : null}
        googleSignup={googleOn ? `/api/auth/google?mode=signup${nextParam}` : null}
        passwordSignUp={passwordSignUp}
        phoneEnabled={phoneOtpEnabled()}
        notice={authNotice(error)}
        initialEmail={typeof email === "string" ? email.slice(0, 254) : ""}
      />
      <SiteFooter />
    </main>
  );
}
