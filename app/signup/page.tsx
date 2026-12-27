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
import { cleanSignupSource } from "@/lib/memberPerks";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Create an account | PortPass Bahamas",
  description: "One PortPass account for booking, joining, or running your business.",
  robots: { index: false, follow: true },
};

// The same door as /login, opened on "Create an account" (normal sign-in
// brief). Guest-first (speed & sign-in brief, 2.1): a confirmation
// screen's "Save this to a free PortPass account" arrives here with
// ?as=customer&email=…&name=… so the form is already filled in. ?as= is no
// longer a question up front: it rides with the new account and decides
// where they land once it exists (no ?as= -> "Which one are you?" then).
// ?utm_source= on the link that brought them (a member perk, the OWN
// conference QR, a counter sign) is kept with the new account as a short
// tag, so sign-ups can be counted by source (brief 10). Nothing else from
// the link is kept.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; as?: string; error?: string; email?: string; name?: string; utm_source?: string }> }) {
  const { next: rawNext, as, error, email, name, utm_source } = await searchParams;
  const source = cleanSignupSource(utm_source);
  const next = safeNext(rawNext, "") || null;
  const initialIntent = as === "business" ? "business" : as === "customer" ? "customer" : null;

  const session = await getSession();
  if (session) {
    const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
    redirect(resolveDestination(session, { next, lastChoice, intent: initialIntent }));
  }

  const [googleOn, passwordSignUp] = await Promise.all([googleSignInEnabled(), passwordSignUpReady()]);
  const nextParam = next ? `&next=${encodeURIComponent(next)}` : "";
  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "Create an account", href: "/signup" }]} />
      <AuthForm
        initialView="signup"
        next={next}
        initialIntent={initialIntent}
        source={source}
        googleLogin={googleOn ? `/api/auth/google?mode=login${nextParam}` : null}
        googleSignup={googleOn ? `/api/auth/google?mode=signup${nextParam}${source ? `&src=${encodeURIComponent(source)}` : ""}` : null}
        passwordSignUp={passwordSignUp}
        phoneEnabled={phoneOtpEnabled()}
        notice={authNotice(error)}
        initialEmail={typeof email === "string" ? email.slice(0, 254) : ""}
        initialName={typeof name === "string" ? name.slice(0, 120) : ""}
      />
      <SiteFooter />
    </main>
  );
}
