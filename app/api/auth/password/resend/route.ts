// @public-route: an account waiting on its confirmation link is signed out.
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { answersAsSent, authErrorFor } from "@/lib/auth/password";
import { confirmUrl, EMAIL, failed, limited, NOT_CONFIGURED, str } from "@/lib/auth/passwordRoute";
import { clientIp, createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient } from "@/lib/auth/server";

const ipLimit = createRateLimiterWithRetry(10, 10 * 60_000);
const emailLimit = createRateLimiterWithRetry(3, 10 * 60_000);

const Body = bodyOf(["email"]);

// "Send the link again" on the check-your-email screen. Same answer
// whether or not there is an unconfirmed account for the address,
// including Supabase's own send limit; only our own limiter shows a wait.
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const ipHit = ipLimit(clientIp(request));
  if (ipHit.limited) return limited("ip", ipHit.retryAfter, "resend");

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = str(body, "email", 254).toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const emailHit = emailLimit(email);
  if (emailHit.limited) return limited("email", emailHit.retryAfter, "resend");

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/resend: not configured", error);
    return NOT_CONFIGURED();
  }

  const { error } = await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: confirmUrl(request) } });
  if (error) {
    console.warn("auth_password_quiet", { step: "resend", providerCode: error.code ?? null, providerStatus: error.status ?? null });
    if (!answersAsSent(error, "resend")) return failed(authErrorFor(error, "resend"), "resend", error);
  }
  return NextResponse.json({ ok: true });
}
