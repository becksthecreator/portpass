// @public-route: signing in is, by definition, done signed out.
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { recordFailedSignIn } from "@/db/alerts";
import { afterResponse } from "@/lib/afterResponse";
import { bootstrapUser } from "@/lib/auth/bootstrap";
import { needsPasswordRotation } from "@/lib/auth/firstConfirmation";
import { safeNext } from "@/lib/auth/next";
import { authErrorFor, isVerifiedUser } from "@/lib/auth/password";
import { EMAIL, failed, limited, NOT_CONFIGURED, NOT_SWITCHED_ON, str } from "@/lib/auth/passwordRoute";
import { clientIp, createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient } from "@/lib/auth/server";
import { sessionForUser } from "@/lib/auth/session";
import { passwordSignUpReady } from "@/lib/auth/settings";

// Per IP, and per IP + email so one person's address can't be locked by
// someone else's guesses from elsewhere. These live in memory; Supabase's
// own sign-in limits and the leaked-password check are the real control.
const ipLimit = createRateLimiterWithRetry(20, 10 * 60_000);
const ipEmailLimit = createRateLimiterWithRetry(10, 10 * 60_000);

const Body = bodyOf(["email", "password", "next"]);

// Email + password sign-in (normal sign-in brief). A wrong password and an
// unknown address read the same. Refused outright while Supabase signs new
// accounts in without confirming them (lib/auth/settings.ts): then anyone
// could make a "confirmed" account for someone else's address straight
// through Supabase's API. An unconfirmed account is never signed in, and
// neither is one whose password was never rotated after its inbox was
// proven (lib/auth/firstConfirmation.ts): that password was chosen by
// whoever made the account, so the owner signs in with a code first.
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const ip = clientIp(request);
  const ipHit = ipLimit(ip);
  if (ipHit.limited) return limited("ip", ipHit.retryAfter, "signin");

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = str(body, "email", 254).toLowerCase();
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!password) return NextResponse.json({ error: "Enter your password." }, { status: 400 });
  const pairHit = ipEmailLimit(`${ip}|${email}`);
  if (pairHit.limited) return limited("email", pairHit.retryAfter, "signin");

  if (!(await passwordSignUpReady())) return NOT_SWITCHED_ON();

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/signin: not configured", error);
    return NOT_CONFIGURED();
  }

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    const f = authErrorFor(error, "signin");
    // Counted for the failed-sign-ins alert: the IP address only.
    if (f.code === "wrong_password") afterResponse(() => recordFailedSignIn("login_failed", ip));
    return failed(f, "signin", error);
  }
  if (!isVerifiedUser(data.user)) {
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    return failed(authErrorFor({ code: "email_not_confirmed" }, "signin"), "signin");
  }
  if (needsPasswordRotation(data.user)) {
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    console.warn("auth_password_failed", { step: "signin", code: "not_rotated" });
    return NextResponse.json({ error: "For your safety, set a new password with “Forgot password?” first.", code: "needs_code" }, { status: 403 });
  }

  await bootstrapUser(data.user);
  const session = await sessionForUser({ id: data.user.id, email: data.user.email ?? null, phone: data.user.phone ?? null });
  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  const meta = data.user.user_metadata ?? {};
  const metaIntent = typeof meta.intent === "string" ? meta.intent : null;
  const next = resolveDestination(session, { next: safeNext(str(body, "next", 512), "") || null, lastChoice, intent: metaIntent });
  return NextResponse.json({ ok: true, next });
}
