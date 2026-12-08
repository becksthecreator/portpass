// @public-route: where the "Confirm your email" and "Reset your password"
// links are proven. Signs the person in, replaces any password set before
// the inbox was proven, runs the same first-sign-in bootstrap as a code or
// Google, then says where to land.
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { EmailOtpType, User } from "@supabase/supabase-js";
import { bodyOf, readJson } from "@/lib/api/body";
import { bootstrapUser } from "@/lib/auth/bootstrap";
import { type IssuedSession, type Reissue, reissueOn, secureFirstConfirmation } from "@/lib/auth/firstConfirmation";
import { safeNext } from "@/lib/auth/next";
import { AUTH_NOTICES, isVerifiedUser, maskEmail } from "@/lib/auth/password";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { afterFirstConfirmation, LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient, createDetachedAuthClient } from "@/lib/auth/server";
import { sessionForUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const LINK_TYPES: readonly EmailOtpType[] = ["email", "signup", "recovery", "magiclink"];
const ipLimited = createRateLimiter(20, 10 * 60_000);

type Finished = { ok: true; next: string; session: IssuedSession | null } | { ok: false; reason: "rotate_failed" };

// After the link is proven and the session exists: rotate first (lib/auth/
// firstConfirmation.ts), then bootstrap, then route. A password sign-up's
// first confirmation goes to "Choose a password for your account"; a reset
// link goes to "Choose a new password".
// When it rotates, the session the link made has ended with the old
// password and `session` is the fresh one to hand on.
async function finish(user: User, reissue: Reissue, recovery: boolean): Promise<Finished> {
  let rotated: boolean;
  let session: IssuedSession | null = null;
  try {
    const result = await secureFirstConfirmation(user, reissue);
    rotated = result.rotated;
    if (result.rotated) session = result.session;
  } catch (error) {
    console.error("auth_link_failed", { stage: "first_confirmation", reason: error instanceof Error ? error.message : "unknown" });
    return { ok: false, reason: "rotate_failed" };
  }
  const { created } = await bootstrapUser(user);
  if (recovery) return { ok: true, next: "/reset-password", session };
  const account = await sessionForUser({ id: user.id, email: user.email ?? null, phone: user.phone ?? null });
  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  const meta = user.user_metadata ?? {};
  const intent = typeof meta.intent === "string" ? meta.intent : null;
  const next = safeNext(meta.signup_next, "") || null;
  const destination = resolveDestination(account, { next, lastChoice, intent, firstArrival: created });
  return { ok: true, next: afterFirstConfirmation(destination, { rotated, signupMethod: meta.signup_method }), session };
}

// GET: a link never signs anyone in by itself being fetched (login CSRF,
// and mail scanners that open links). ?token_hash= links go to the
// /confirm page, whose button POSTs here. Supabase's default template comes
// back with ?code= (PKCE), which only works in the browser that asked, so
// it can't be planted on someone else; it is exchanged here, unless someone
// is already signed in.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const code = url.searchParams.get("code");
  const recovery = type === "recovery" || url.searchParams.get("flow") === "recovery";
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  if (tokenHash) {
    const page = new URL("/confirm", url.origin);
    page.searchParams.set("token_hash", tokenHash.slice(0, 200));
    if (type) page.searchParams.set("type", type.slice(0, 20));
    return NextResponse.redirect(page);
  }
  if (!code) return to("/login?error=link_failed");

  let client;
  try {
    client = await createAuthClient();
  } catch {
    return to("/login?error=link_failed");
  }
  const { data: current } = await client.auth.getUser();
  if (current.user) return to("/confirm?signed_in=1");

  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.warn("auth_link_failed", { stage: "exchange", recovery, code: error?.code, status: error?.status });
    return to(`/login?error=${recovery ? "reset_expired" : "link_expired"}`);
  }
  if (!isVerifiedUser(data.user)) {
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    return to("/login?error=link_failed");
  }
  const done = await finish(data.user, reissueOn(client), recovery);
  if (!done.ok) {
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    return to("/login?error=link_failed");
  }
  return to(done.next);
}

const Body = bodyOf(["token_hash", "type"]);

// POST from the /confirm page's "Continue" button. The link is proven on a
// client that keeps nothing, so nothing changes for this browser until it
// is; someone already signed in here is refused before the link is used.
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  if (ipLimited(clientIp(request))) return NextResponse.json({ error: "Too many tries for now. Wait a few minutes and try again." }, { status: 429 });

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  const tokenHash = typeof body?.token_hash === "string" ? body.token_hash.trim().slice(0, 200) : "";
  const type = LINK_TYPES.find((t) => t === body?.type) ?? null;
  if (!tokenHash || !type) return NextResponse.json({ error: AUTH_NOTICES.link_failed, code: "link_failed" }, { status: 400 });
  const recovery = type === "recovery";

  let client;
  let detached;
  try {
    client = await createAuthClient();
    detached = createDetachedAuthClient();
  } catch (error) {
    console.error("auth/confirm: not configured", error);
    return NextResponse.json({ error: "Sign-in isn't available right now." }, { status: 503 });
  }

  const { data: current } = await client.auth.getUser();
  if (current.user) {
    return NextResponse.json({ error: `You’re signed in as ${maskEmail(current.user.email)}. Sign out first, then open the link again.`, code: "signed_in" }, { status: 409 });
  }

  const { data, error } = await detached.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error || !data.user || !data.session) {
    console.warn("auth_link_failed", { stage: "verify", type, code: error?.code, status: error?.status });
    const key = recovery ? "reset_expired" : "link_expired";
    return NextResponse.json({ error: AUTH_NOTICES[key], code: key }, { status: 400 });
  }
  if (!isVerifiedUser(data.user)) {
    await detached.auth.signOut({ scope: "local" }).catch(() => undefined);
    return NextResponse.json({ error: AUTH_NOTICES.link_failed, code: "link_failed" }, { status: 400 });
  }

  // Rotation runs before this browser gets the session.
  const done = await finish(data.user, reissueOn(detached), recovery);
  if (!done.ok) {
    await detached.auth.signOut({ scope: "local" }).catch(() => undefined);
    return NextResponse.json({ error: "We couldn’t finish signing you in. Ask for a new link and try again.", code: "link_failed" }, { status: 503 });
  }
  const handOn = done.session ?? data.session;
  const { error: setError } = await client.auth.setSession({ access_token: handOn.access_token, refresh_token: handOn.refresh_token });
  if (setError) {
    console.error("auth/confirm: session not kept", { code: setError.code, status: setError.status });
    return NextResponse.json({ error: "We couldn’t finish signing you in. Open the link again, or use “Forgot password?” on the sign-in page.", code: "link_failed" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, next: done.next });
}
