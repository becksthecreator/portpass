// @public-route: where Google sends the browser back. Exchanges the code
// for a session, runs the same first-sign-in bootstrap the email code
// does (profile, founder role, invites, person link), then lands the
// person where the email flow would (lib/auth/routing.ts).
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { bootstrapUser } from "@/lib/auth/bootstrap";
import { reissueOn, secureFirstConfirmation } from "@/lib/auth/firstConfirmation";
import { safeNext } from "@/lib/auth/next";
import { isVerifiedUser } from "@/lib/auth/password";
import { afterFirstConfirmation, LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { createAuthClient } from "@/lib/auth/server";
import { sessionForUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "") || null;
  const intent = url.searchParams.get("intent") === "business" ? "business" : url.searchParams.get("intent") === "customer" ? "customer" : null;
  const back = new URL("/login", url.origin);
  if (next) back.searchParams.set("next", next);

  if (!code) {
    back.searchParams.set("error", "google_failed");
    return NextResponse.redirect(back);
  }

  let client;
  try {
    client = await createAuthClient();
  } catch {
    back.searchParams.set("error", "google_unavailable");
    return NextResponse.redirect(back);
  }

  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.warn("auth_google_failed", { stage: "exchange", code: error?.code, status: error?.status });
    back.searchParams.set("error", "google_failed");
    return NextResponse.redirect(back);
  }

  if (!isVerifiedUser(data.user)) {
    console.warn("auth_google_failed", { stage: "unverified" });
    await client.auth.signOut().catch(() => undefined);
    back.searchParams.set("error", "google_failed");
    return NextResponse.redirect(back);
  }

  // Google confirming an address for the first time also replaces any
  // password set before it was proven, and ends other sessions
  // (lib/auth/firstConfirmation.ts).
  let rotated: boolean;
  try {
    rotated = (await secureFirstConfirmation(data.user, reissueOn(client))).rotated;
  } catch (error) {
    console.warn("auth_google_failed", { stage: "first_confirmation", reason: error instanceof Error ? error.message : "unknown" });
    await client.auth.signOut().catch(() => undefined);
    back.searchParams.set("error", "google_failed");
    return NextResponse.redirect(back);
  }

  const { created } = await bootstrapUser(data.user, { signupSource: url.searchParams.get("src") });
  const session = await sessionForUser({ id: data.user.id, email: data.user.email ?? null, phone: data.user.phone ?? null });
  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  const metaIntent = typeof data.user.user_metadata?.intent === "string" ? (data.user.user_metadata.intent as string) : null;
  const destination = resolveDestination(session, { next, lastChoice, intent: intent ?? metaIntent, firstArrival: created });
  return NextResponse.redirect(new URL(afterFirstConfirmation(destination, { rotated, signupMethod: data.user.user_metadata?.signup_method }), url.origin));
}
