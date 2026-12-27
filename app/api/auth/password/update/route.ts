import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { requireSignedInApi } from "@/lib/auth/guards";
import { safeNext } from "@/lib/auth/next";
import { authErrorFor, FRESH_PROOF_NEEDED, hasFreshInboxProof, passwordProblem, SECOND_STEP_NEEDED, secondStepPending } from "@/lib/auth/password";
import { failed, limited, NOT_CONFIGURED, rawPassword, str } from "@/lib/auth/passwordRoute";
import { createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient, createDetachedAuthClient } from "@/lib/auth/server";

const userLimit = createRateLimiterWithRetry(10, 10 * 60_000);

const Body = bodyOf(["password", "currentPassword", "next"]);

// "Choose a password for your account" (just confirmed) and "Choose a new
// password" (a reset link). Signed-in only, and a change needs fresh proof
// (security review of #311): a session started in the last 15 minutes by a
// reset link, a code or a confirmation link -- or the current password,
// checked on a separate client that leaves this session's cookies alone.
// A stolen session alone can't set a password.
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const auth = await requireSignedInApi();
  if (!auth.ok) return NextResponse.json({ error: "This link has expired. Ask for a new one from the sign-in page.", code: "expired" }, { status: 401 });
  const { session } = auth;

  const hit = userLimit(session.userId);
  if (hit.limited) return limited("email", hit.retryAfter, "update");

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const password = rawPassword(body);
  const problem = passwordProblem(password, session.email ?? "");
  if (problem) return NextResponse.json({ error: problem, code: "weak_password" }, { status: 400 });

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/update: not configured", error);
    return NOT_CONFIGURED();
  }

  // Two-step login first: an account with an authenticator changes its
  // password only from a session that has entered a code (Supabase refuses
  // otherwise). Said plainly, with nothing changed.
  const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (secondStepPending(aal)) {
    console.warn("auth_password_failed", { step: "update", code: "second_step" });
    return NextResponse.json({ error: SECOND_STEP_NEEDED, code: "second_step" }, { status: 403 });
  }

  const { data: claimsData } = await client.auth.getClaims();
  const fresh = hasFreshInboxProof(claimsData?.claims?.amr, Math.floor(Date.now() / 1000));
  if (!fresh) {
    const current = typeof body.currentPassword === "string" ? body.currentPassword.slice(0, 200) : "";
    if (!current || !session.email || !(await currentPasswordMatches(session.email, current))) {
      console.warn("auth_password_failed", { step: "update", code: "not_fresh", triedCurrent: Boolean(current) });
      return NextResponse.json({ error: FRESH_PROOF_NEEDED, code: "not_fresh" }, { status: 403 });
    }
  }

  const { error } = await client.auth.updateUser({ password });
  if (error) return failed(authErrorFor(error, "update"), "update", error);

  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  const next = resolveDestination(session, { next: safeNext(str(body, "next", 512), "") || null, lastChoice });
  return NextResponse.json({ ok: true, next });
}

// Checked on a client that keeps nothing, so this session's cookies stay as
// they are; the extra session it makes is ended at once.
async function currentPasswordMatches(email: string, password: string): Promise<boolean> {
  try {
    const detached = createDetachedAuthClient();
    const { data, error } = await detached.auth.signInWithPassword({ email, password });
    if (error || !data.session) return false;
    await detached.auth.signOut({ scope: "local" }).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}
