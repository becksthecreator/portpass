import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/admin";
import { hasPlatformRole } from "@/lib/auth/guards";
import { STAFF_SESSION_MAX_AGE_SECONDS } from "@/lib/staffSession";
import {
  FUTPREP_STAFF_COOKIE,
  createBootstrapAdmin,
  makeStaffToken,
} from "@/app/futprep/staff-auth";
import { STAFF_PASSWORD_RULE } from "@/lib/staffPassword";

export async function POST(request: Request) {
  // The first login is set up by a PortPass platform owner (a founder),
  // signed in with the admin second step, never by whoever finds the page
  // (audit finding 9; owner only, Antonio's call, 11 Oct 2026).
  const founder = await requireAdminApi();
  if (!founder.ok) return founder.response;
  if (!hasPlatformRole(founder.session, "platform_owner")) return NextResponse.json({ error: "Only a PortPass owner can set up the first account." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { name?: string; accountKey?: string; pin?: string };
  const name = String(body.name ?? "").trim();
  const accountKey = String(body.accountKey ?? "").trim().toLowerCase();
  const pin = String(body.pin ?? "");

  try {
    await createBootstrapAdmin({ name, accountKey, pin });
    const token = await makeStaffToken(accountKey, pin);
    if (!token) throw new Error("Could not sign in the new admin account.");

    const response = NextResponse.json({ ok: true });
    response.cookies.set(FUTPREP_STAFF_COOKIE, token, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: STAFF_SESSION_MAX_AGE_SECONDS,
    });
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "ALREADY_BOOTSTRAPPED") return NextResponse.json({ error: "An admin account already exists. Sign in instead." }, { status: 409 });
    if (message === "NAME_REQUIRED") return NextResponse.json({ error: "Enter your name." }, { status: 400 });
    if (message === "INVALID_ACCOUNT_KEY") return NextResponse.json({ error: "Account name must be 3-40 characters: lowercase letters, numbers, - or _." }, { status: 400 });
    if (message === "INVALID_PIN") return NextResponse.json({ error: STAFF_PASSWORD_RULE }, { status: 400 });
    if (message === "ACCOUNT_KEY_TAKEN") return NextResponse.json({ error: "That account name is taken." }, { status: 409 });
    console.error("Futprep bootstrap-admin error", error);
    return NextResponse.json({ error: "Could not create the admin account." }, { status: 500 });
  }
}
