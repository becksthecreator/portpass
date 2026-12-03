import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { passwordFailure, passwordProblem } from "@/lib/auth/password";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { LAST_CHOICE_COOKIE, resolveDestination } from "@/lib/auth/routing";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { createAuthClient } from "@/lib/auth/server";
import { sessionForUser } from "@/lib/auth/session";

// Sets a new password for the person signed in. /reset-password calls it
// after a "Forgot password?" link has signed them in; that is also how an
// account made with emailed codes gets its first password.
const ipLimited = createRateLimiter(10, 10 * 60_000);

// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["password"]);

export async function POST(request: Request) {
  const refused = rejectCrossSite(request);
  if (refused) return refused;
  if (ipLimited(clientIp(request))) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const password = typeof read.value?.password === "string" ? read.value.password : "";
  const problem = passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem, code: "weak_password" }, { status: 400 });

  let client;
  try {
    client = await createAuthClient();
  } catch (error) {
    console.error("auth/password/update: not configured", error);
    return NextResponse.json({ error: "Sign-in isn't available right now." }, { status: 503 });
  }

  const { data: current } = await client.auth.getUser();
  if (!current.user) {
    return NextResponse.json({ error: "That link has run out. Use Forgot password on the sign-in page to get a new one." }, { status: 401 });
  }

  const { data, error } = await client.auth.updateUser({ password });
  if (error || !data.user) {
    console.warn("auth_password_update_failed", { status: error?.status, code: error?.code });
    const words = error ? passwordFailure(error) : null;
    return NextResponse.json({ error: words ?? "We couldn’t save that password. Try again, or ask for a new link." }, { status: 400 });
  }

  const session = await sessionForUser({ id: data.user.id, email: data.user.email ?? null, phone: data.user.phone ?? null });
  const lastChoice = (await cookies()).get(LAST_CHOICE_COOKIE)?.value ?? null;
  return NextResponse.json({ ok: true, next: resolveDestination(session, { next: null, lastChoice }) });
}
