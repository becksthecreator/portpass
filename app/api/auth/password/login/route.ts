import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { recordFailedSignIn } from "@/db/alerts";
import { afterResponse } from "@/lib/afterResponse";
import { bootstrapUser } from "@/lib/auth/bootstrap";
import { SIGN_IN_FAILED } from "@/lib/auth/password";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient } from "@/lib/auth/server";
import { sessionForUser } from "@/lib/auth/session";

// @public-route: signing in with a password is, by definition, unauthenticated.
// The same limits the emailed code had (Brief 21, part C): twenty tries per
// address per ten minutes, and five per email, so a password can't be
// guessed at speed from one place or spread across many.
const ipLimited = createRateLimiter(20, 10 * 60_000);
const emailLimited = createRateLimiter(5, 10 * 60_000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(body: Record<string, unknown>, key: string, max: number): string {
  return typeof body[key] === "string" ? body[key].trim().slice(0, max) : "";
}

// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["email", "password", "next", "intent"]);

export async function POST(request: Request) {
  // Another site must not be able to sign a visitor in to an account of its choosing.
  const refused = rejectCrossSite(request);
  if (refused) return refused;

  const ip = clientIp(request);
  if (ipLimited(ip)) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = str(body, "email", 254).toLowerCase();
  // Never trimmed: spaces can be part of a password. Never logged.
  const password = typeof body.password === "string" ? body.password : "";
  if (!EMAIL.test(email) || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  // No real password is this long; Supabase is not asked to hash a megabyte.
  if (password.length > 1024) return NextResponse.json({ error: SIGN_IN_FAILED }, { status: 400 });
  if (emailLimited(email)) return NextResponse.json({ error: "Too many attempts for this email. Try again in a few minutes, or use Forgot password." }, { status: 429 });

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/login: not configured", error);
    return NextResponse.json({ error: "Sign-in isn't available right now." }, { status: 503 });
  }

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    // Status and code only: never the email or the password.
    if (error) console.warn("auth_password_failed", { status: error.status, code: error.code });
    afterResponse(() => recordFailedSignIn("login_failed", ip));
    // Supabase checks the password before it says an email is unconfirmed,
    // so this answer only ever reaches someone who knows the password.
    if (error?.code === "email_not_confirmed") {
      return NextResponse.json({ error: "Confirm your email first: open the link we sent when you created the account. No email? Use Forgot password." }, { status: 400 });
    }
    // Every other refusal (wrong password, no such account, no password set
    // yet) gets the same words, so nobody learns who has an account.
    return NextResponse.json({ error: SIGN_IN_FAILED }, { status: 400 });
  }

  await bootstrapUser(data.user);
  const session = await sessionForUser({ id: data.user.id, email: data.user.email ?? null, phone: data.user.phone ?? null });
  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  const metaIntent = typeof data.user.user_metadata?.intent === "string" ? (data.user.user_metadata.intent as string) : null;
  const next = resolveDestination(session, { next: str(body, "next", 512) || null, lastChoice, intent: str(body, "intent", 20) || metaIntent });

  return NextResponse.json({ ok: true, next });
}
