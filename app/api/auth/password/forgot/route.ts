import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { RESET_SENT } from "@/lib/auth/password";
import { clientIp, createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { appLimitFailure } from "@/lib/auth/sendErrors";
import { createAuthClient } from "@/lib/auth/server";

// @public-route: "Forgot password?" is for people who can't sign in. It is
// also how someone who signed in with emailed codes sets their first
// password: Supabase's recovery link works for any account.
const ipLimit = createRateLimiterWithRetry(10, 10 * 60_000);
// Per email, silently: going over it gets the same answer as everything
// else, so the limit can't be used to learn who has an account.
const emailLimit = createRateLimiterWithRetry(3, 10 * 60_000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["email"]);

export async function POST(request: Request) {
  const refused = rejectCrossSite(request);
  if (refused) return refused;

  // By address only: the same for every email, so it says nothing about one.
  const ipHit = ipLimit(clientIp(request));
  if (ipHit.limited) {
    const f = appLimitFailure("ip", ipHit.retryAfter);
    return NextResponse.json({ error: f.error, code: f.code, retryAfter: f.retryAfter }, { status: f.status });
  }

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const email = typeof read.value?.email === "string" ? read.value.email.trim().slice(0, 254).toLowerCase() : "";
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

  const sent = NextResponse.json({ ok: true, message: RESET_SENT });
  if (emailLimit(email).limited) return sent;

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/forgot: not configured", error);
    return NextResponse.json({ error: "Sign-in isn't available right now." }, { status: 503 });
  }

  // The link comes back through /api/auth/confirm, which signs the person in
  // for this one purpose and opens /reset-password.
  const confirm = new URL("/api/auth/confirm", new URL(request.url).origin);
  confirm.searchParams.set("next", "/reset-password");
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: confirm.toString() });
  if (error) {
    // Logged with status and code only, and never told to the visitor:
    // Supabase's own refusals (a resend too soon for one address, say) can
    // differ between an email with an account and one without.
    console.warn("auth_reset_failed", { status: error.status, code: error.code });
  }
  return sent;
}
