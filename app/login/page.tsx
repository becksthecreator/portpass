import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm } from "@/app/_components/auth/AuthForm";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { googleSignInEnabled } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/next";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sign in | PortPass Bahamas",
  description: "Sign in to PortPass with your email and password.",
  robots: { index: false, follow: true },
};

// What a failed Google round trip (app/api/auth/google, /callback) or an
// emailed link that didn't work (app/api/auth/confirm) says.
const NOTICES: Record<string, string> = {
  google_unavailable: "Google sign-in isn’t switched on yet. Use your email instead.",
  google_failed: "Google didn’t complete the sign-in. Try again, or use your email.",
  link_failed: "That link has run out or was already used. Ask for a new one below.",
};

// The one door (speed & sign-in brief, 29 Sept, 2.7): Continue with Google
// (only when it is switched on), then email and password, then "you don't
// need an account to book", and a small "I run a business" at the bottom.
// All of that lives in AuthForm.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; email?: string; forgot?: string }> }) {
  const { next: rawNext, error, email, forgot } = await searchParams;
  const next = safeNext(rawNext, "") || null;

  const session = await getSession();
  if (session) {
    const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
    redirect(resolveDestination(session, { next, lastChoice }));
  }

  // The Google button shows only once Google is switched on in Supabase.
  const google = (await googleSignInEnabled()) ? `/api/auth/google?mode=login${next ? `&next=${encodeURIComponent(next)}` : ""}` : null;
  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "Sign in", href: "/login" }]} />
      <AuthForm mode="login" next={next} google={google} notice={error ? NOTICES[error] ?? null : null} startForgot={forgot === "1"} initialEmail={typeof email === "string" ? email.slice(0, 254) : ""} />
      <SiteFooter />
    </main>
  );
}
