import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { bootstrapUser } from "@/lib/auth/bootstrap";
import { safeNext } from "@/lib/auth/next";
import { passwordFailure, passwordProblem, SIGNUP_CHECK_EMAIL } from "@/lib/auth/password";
import { clientIp, createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { appLimitFailure, supabaseSendFailure, type SendFailure } from "@/lib/auth/sendErrors";
import { createAuthClient } from "@/lib/auth/server";
import { sessionForUser } from "@/lib/auth/session";
import { readSignupDetails } from "@/lib/auth/signupDetails";

// @public-route: this is how anyone creates an account. The same limits the
// emailed-code sign-up had: ten per address and five per email in ten minutes.
const ipLimit = createRateLimiterWithRetry(10, 10 * 60_000);
const emailLimit = createRateLimiterWithRetry(5, 10 * 60_000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(body: Record<string, unknown>, key: string, max: number): string {
  return typeof body[key] === "string" ? body[key].trim().slice(0, max) : "";
}

function fail(f: SendFailure, reason: string) {
  console.warn("auth_signup_failed", { reason, code: f.code, retryAfter: f.retryAfter ?? null });
  return NextResponse.json({ error: f.error, code: f.code, retryAfter: f.retryAfter }, { status: f.status });
}

// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["email", "password", "next", "intent", "fullName", "phone", "source", "businessName", "section"]);

export async function POST(request: Request) {
  const refused = rejectCrossSite(request);
  if (refused) return refused;

  const ip = clientIp(request);
  const ipHit = ipLimit(ip);
  if (ipHit.limited) return fail(appLimitFailure("ip", ipHit.retryAfter), "ip_limit");

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = str(body, "email", 254).toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  // Checked here as well as in the form: the form can be skipped.
  const password = typeof body.password === "string" ? body.password : "";
  const problem = passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem, code: "weak_password" }, { status: 400 });
  const emailHit = emailLimit(email);
  if (emailHit.limited) return fail(appLimitFailure("email", emailHit.retryAfter), "email_limit");

  const details = await readSignupDetails(body);
  if (!details.ok) return details.response;

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/signup: not configured", error);
    return NextResponse.json({ error: "Sign-up isn't available right now." }, { status: 503 });
  }

  // The confirmation link comes back through /api/auth/confirm, which signs
  // the person in and sends them on to where they were going.
  const next = safeNext(str(body, "next", 512), "") || "";
  const confirm = new URL("/api/auth/confirm", new URL(request.url).origin);
  if (next) confirm.searchParams.set("next", next);

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: confirm.toString(), data: Object.keys(details.data).length ? details.data : undefined },
  });
  if (error) {
    // Status and code only: the provider's message can quote the address typed.
    console.warn("auth/password/signup: signUp refused", { status: error.status, code: error.code });
    const weak = passwordFailure(error);
    if (weak) return NextResponse.json({ error: weak, code: "weak_password" }, { status: 400 });
    // An email that already has an account gets the same answer as a new
    // one (only when Supabase is set to say so rather than hide it).
    if (error.code === "user_already_exists" || error.code === "email_exists") return NextResponse.json({ ok: true, confirm: true, message: SIGNUP_CHECK_EMAIL });
    return fail(supabaseSendFailure(error, "signup"), "supabase");
  }

  // "Confirm email" on (the setting Bex keeps on): no session until the
  // link in the email is opened. An address that already has an account
  // lands here too, with no email sent, and gets the very same answer.
  if (!data.session || !data.user) return NextResponse.json({ ok: true, confirm: true, message: SIGNUP_CHECK_EMAIL });

  // "Confirm email" off: signed in straight away.
  await bootstrapUser(data.user);
  const session = await sessionForUser({ id: data.user.id, email: data.user.email ?? null, phone: data.user.phone ?? null });
  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  return NextResponse.json({ ok: true, next: resolveDestination(session, { next: next || null, lastChoice, intent: details.data.intent ?? null }) });
}
