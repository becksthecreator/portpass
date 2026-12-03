// @public-route: where the links in sign-in emails land (confirm a new
// account, set a new password). Opening one is how the person proves the
// email is theirs, so there is no session yet by definition.
//
// Two kinds of link arrive here:
//  - ?token_hash=…&type=recovery|signup|email, from an email template that
//    links straight here (the setup in docs: it works in any browser, so a
//    link opened in the phone's mail app still signs in);
//  - ?code=…, from Supabase's default templates, which go through Supabase
//    first. That one can only be finished in the browser that asked for the
//    email, because it needs the one-time check cookie that browser holds.
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { saveSignInCodeUsed } from "@/db/adminHealth";
import { afterResponse } from "@/lib/afterResponse";
import { bootstrapUser } from "@/lib/auth/bootstrap";
import { safeNext } from "@/lib/auth/next";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { createAuthClient } from "@/lib/auth/server";
import { sessionForUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const ipLimited = createRateLimiter(20, 10 * 60_000);

const TYPES: ReadonlySet<string> = new Set(["recovery", "signup", "email"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") ?? "";
  const code = url.searchParams.get("code");
  const recovery = type === "recovery" || url.searchParams.get("next") === "/reset-password";
  const next = recovery ? "/reset-password" : safeNext(url.searchParams.get("next"), "") || null;

  const failed = () => {
    const back = new URL("/login", url.origin);
    back.searchParams.set("error", "link_failed");
    if (recovery) back.searchParams.set("forgot", "1");
    return NextResponse.redirect(back);
  };

  if (ipLimited(clientIp(request))) return failed();
  if (!(tokenHash && TYPES.has(type)) && !code) return failed();

  let client;
  try {
    client = await createAuthClient();
  } catch {
    return failed();
  }

  const { data, error } = tokenHash && TYPES.has(type)
    ? await client.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType })
    : await client.auth.exchangeCodeForSession(code ?? "");
  if (error || !data.user) {
    console.warn("auth_link_failed", { kind: tokenHash ? "token_hash" : "code", code: error?.code, status: error?.status });
    return failed();
  }

  // A sign-in email just arrived and was opened: Admin -> Phase 1 shows
  // when this last happened. Only the time is kept.
  afterResponse(() => saveSignInCodeUsed());

  await bootstrapUser(data.user);
  if (recovery) return NextResponse.redirect(new URL("/reset-password", url.origin));

  const session = await sessionForUser({ id: data.user.id, email: data.user.email ?? null, phone: data.user.phone ?? null });
  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  const metaIntent = typeof data.user.user_metadata?.intent === "string" ? (data.user.user_metadata.intent as string) : null;
  return NextResponse.redirect(new URL(resolveDestination(session, { next, lastChoice, intent: metaIntent }), url.origin));
}
