import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { createAuthClient } from "@/lib/auth/server";
import { clientIp, createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { appLimitFailure, supabaseSendFailure, type SendFailure } from "@/lib/auth/sendErrors";
import { readSignupDetails } from "@/lib/auth/signupDetails";

// @public-route: this is how anyone starts signing in.
const ipLimit = createRateLimiterWithRetry(10, 10 * 60_000);
const emailLimit = createRateLimiterWithRetry(5, 10 * 60_000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(body: Record<string, unknown>, key: string, max: number): string {
  return typeof body[key] === "string" ? body[key].trim().slice(0, max) : "";
}

function fail(f: SendFailure, reason: string) {
  // Every failed send is logged with its reason (02 brief, A2.4). The
  // address is not: the log is for spotting a stuck mailer, not people.
  console.warn("auth_send_failed", { reason, code: f.code, retryAfter: f.retryAfter ?? null });
  return NextResponse.json({ error: f.error, code: f.code, retryAfter: f.retryAfter }, { status: f.status });
}

// Sends a 6-digit code. The sign-in screens use email + password now
// (app/api/auth/password/*); this route and /api/auth/verify stay for the
// end-to-end and screenshot scripts, which sign in with a generated code.
// /signup may create the account; /login may not
// (shouldCreateUser: false), so a mistyped address on the sign-in screen
// no longer leaves a stray user behind -- the screen says there is no
// account and links to sign-up instead. What they typed at sign-up (name,
// phone, business intent) rides along as user_metadata and is read back
// once the code is verified (lib/auth/bootstrap.ts).
// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["email", "mode", "intent", "fullName", "phone", "source", "businessName", "section"]);

export async function POST(request: Request) {
  const ip = clientIp(request);
  const ipHit = ipLimit(ip);
  if (ipHit.limited) return fail(appLimitFailure("ip", ipHit.retryAfter), "ip_limit");

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = str(body, "email", 254).toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const emailHit = emailLimit(email);
  if (emailHit.limited) return fail(appLimitFailure("email", emailHit.retryAfter), "email_limit");

  const mode: "login" | "signup" = str(body, "mode", 10) === "signup" ? "signup" : "login";
  const details = await readSignupDetails(body);
  if (!details.ok) return details.response;
  const data: Record<string, string> = mode === "signup" ? details.data : {};

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/send: not configured", error);
    return NextResponse.json({ error: "Sign-in isn't available right now." }, { status: 503 });
  }

  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: mode === "signup", data: Object.keys(data).length ? data : undefined },
  });
  if (error) {
    // Status and code only: the provider's message can quote the address typed.
    console.error("auth/send: signInWithOtp failed", { status: error.status, code: error.code });
    return fail(supabaseSendFailure(error, mode), "supabase");
  }

  return NextResponse.json({ ok: true });
}
