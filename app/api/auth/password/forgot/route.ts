// @public-route: someone who forgot their password is signed out.
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { answersAsSent, authErrorFor } from "@/lib/auth/password";
import { confirmUrl, EMAIL, failed, limited, NOT_CONFIGURED, NOT_SWITCHED_ON, str } from "@/lib/auth/passwordRoute";
import { clientIp, createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient } from "@/lib/auth/server";
import { passwordSignUpReady } from "@/lib/auth/settings";

const ipLimit = createRateLimiterWithRetry(10, 10 * 60_000);
const emailLimit = createRateLimiterWithRetry(3, 10 * 60_000);

const Body = bodyOf(["email"]);

// "Forgot password?" (normal sign-in brief). Supabase emails a link to set
// a new one; it opens /confirm, which signs them in for that purpose and
// goes on to /reset-password. The answer never says whether the address
// has an account: the same "check your email" whatever Supabase says,
// including its own send limit (lib/auth/password.ts answersAsSent). Only
// our own limiter shows a wait.
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const ipHit = ipLimit(clientIp(request));
  if (ipHit.limited) return limited("ip", ipHit.retryAfter, "forgot");

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = str(body, "email", 254).toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const emailHit = emailLimit(email);
  if (emailHit.limited) return limited("email", emailHit.retryAfter, "forgot");

  if (!(await passwordSignUpReady())) return NOT_SWITCHED_ON();

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/forgot: not configured", error);
    return NOT_CONFIGURED();
  }

  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: confirmUrl(request, "recovery") });
  if (error) {
    console.warn("auth_password_quiet", { step: "forgot", providerCode: error.code ?? null, providerStatus: error.status ?? null });
    if (!answersAsSent(error, "forgot")) return failed(authErrorFor(error, "forgot"), "forgot", error);
  }
  return NextResponse.json({ ok: true });
}
