// @public-route: creating an account is, by definition, done signed out.
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { safeNext } from "@/lib/auth/next";
import { randomPassword } from "@/lib/auth/firstConfirmation";
import { answersAsSent, authErrorFor } from "@/lib/auth/password";
import { confirmUrl, EMAIL, failed, limited, NOT_CONFIGURED, NOT_SWITCHED_ON, str } from "@/lib/auth/passwordRoute";
import { clientIp, createRateLimiterWithRetry } from "@/lib/auth/rateLimit";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient } from "@/lib/auth/server";
import { passwordSignUpReady } from "@/lib/auth/settings";
import { cleanSignupSource } from "@/lib/memberPerks";

const ipLimit = createRateLimiterWithRetry(10, 10 * 60_000);
const emailLimit = createRateLimiterWithRetry(5, 10 * 60_000);

const Body = bodyOf(["email", "fullName", "intent", "next", "source"]);

// Sign-up for an email + password account (normal sign-in brief). Nobody
// chooses a password before proving they own the inbox (security review
// of #311): the account is made with a random password nobody knows (never
// stored, logged or returned), Supabase keeps it unconfirmed and emails a
// link, and nothing is signed in here. The link's page (/confirm) signs
// them in, the password is rotated again (lib/auth/firstConfirmation.ts)
// and they choose their own on "Choose a password for your account".
//
// The answer is the same whether or not the address already has an
// account, and Supabase's own send limit reads like success too (it would
// otherwise tell a stranger the address was just used): only our own
// limiter shows a wait.
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const ipHit = ipLimit(clientIp(request));
  if (ipHit.limited) return limited("ip", ipHit.retryAfter, "signup");

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body: Record<string, unknown> | null = read.value;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const email = str(body, "email", 254).toLowerCase();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const emailHit = emailLimit(email);
  if (emailHit.limited) return limited("email", emailHit.retryAfter, "signup");

  // Only while Supabase asks new accounts to confirm their email; until
  // then the form offers the emailed code instead (lib/auth/settings.ts).
  if (!(await passwordSignUpReady())) return NOT_SWITCHED_ON();

  // signup_method marks the account for "Choose a password" once confirmed.
  const data: Record<string, string> = { signup_method: "password" };
  const fullName = str(body, "fullName", 120);
  if (fullName) data.full_name = fullName;
  const intent = str(body, "intent", 20);
  if (intent === "business" || intent === "customer") data.intent = intent;
  const next = safeNext(str(body, "next", 512), "");
  if (next) data.signup_next = next;
  const source = cleanSignupSource(str(body, "source", 40));
  if (source) data.signup_source = source;

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/signup: not configured", error);
    return NOT_CONFIGURED();
  }

  const { data: result, error } = await client.auth.signUp({
    email,
    password: randomPassword(),
    options: { emailRedirectTo: confirmUrl(request), data },
  });
  if (error) {
    // An existing address and Supabase's send limit read exactly like a new one.
    if (answersAsSent(error, "signup")) {
      console.warn("auth_password_quiet", { step: "signup", providerCode: error.code ?? null, providerStatus: error.status ?? null });
      return NextResponse.json({ ok: true });
    }
    return failed(authErrorFor(error, "signup"), "signup", error);
  }
  // With "Confirm email" on there is never a session here. If Supabase ever
  // hands one back, it is not kept: the address is still unproven.
  if (result.session) {
    console.warn("auth_password_signup_autoconfirmed");
    await client.auth.signOut().catch(() => undefined);
  }
  return NextResponse.json({ ok: true });
}
