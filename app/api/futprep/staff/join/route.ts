import { NextResponse } from "next/server";
import { logAudit } from "@/db/audit";
import { staffInviteIsOpen, useStaffInvite } from "@/db/staffInvites";
import { bodyOf, readJson } from "@/lib/api/body";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { rejectCrossSite } from "@/lib/auth/sameOrigin";
import { hashInviteToken, INVITE_INVALID, joinProblemMessage, parseJoin, TOKEN_PATTERN } from "@/lib/staffInvite";

// The page an invite link opens (/futprep/staff/join#<token>) posts here.
// The token only ever arrives in this body (D1): never in a path or query,
// so it is in no request log, analytics path or Referer. "check" says
// whether the link still works; "join" spends it and makes a login that
// stays switched off until an admin approves it (D2). Every failure of the
// link reads the same. Nothing here logs the token, the PIN or the body.
const perIp = createRateLimiter(10, 10 * 60_000);
const perToken = createRateLimiter(5, 10 * 60_000);

const Body = bodyOf(["action", "token", "accountKey", "pin", "pinAgain", "displayName", "positionTitle", "bio"]);
const NO_STORE = { "Cache-Control": "private, no-store" };
const invalid = () => NextResponse.json({ error: INVITE_INVALID, code: "invite_invalid" }, { status: 404, headers: NO_STORE });

export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  if (perIp(clientIp(request))) return NextResponse.json({ error: "Too many tries for now. Wait a few minutes and try again." }, { status: 429, headers: NO_STORE });

  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body = read.value;
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!TOKEN_PATTERN.test(token)) return invalid();
  if (perToken(hashInviteToken(token))) return NextResponse.json({ error: "Too many tries for now. Wait a few minutes and try again." }, { status: 429, headers: NO_STORE });

  try {
    if (body.action === "check") {
      return (await staffInviteIsOpen(token)) ? NextResponse.json({ ok: true }, { headers: NO_STORE }) : invalid();
    }
    if (body.action !== "join") return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });

    // The link first, so nobody without a working one learns anything else,
    // an account name being taken included.
    if (!(await staffInviteIsOpen(token))) return invalid();
    const parsed = parseJoin(body);
    if (!parsed.ok) return NextResponse.json({ error: joinProblemMessage(parsed.problem), code: parsed.problem }, { status: parsed.problem === "token" ? 404 : 400, headers: NO_STORE });

    const used = await useStaffInvite(parsed.value);
    if (!used.ok) {
      if (used.code === "ACCOUNT_KEY_TAKEN") return NextResponse.json({ error: "That account name is taken. Choose another.", code: "account_key_taken" }, { status: 409, headers: NO_STORE });
      if (used.code === "NAME_TAKEN") return NextResponse.json({ error: "Someone on the team already has this name and role. Ask your coach lead.", code: "name_taken" }, { status: 409, headers: NO_STORE });
      return invalid();
    }
    await logAudit({ organizationId: 1, action: "futprep.staff_joined", targetTable: "staff_members", targetId: used.staffId, after: { active: false } }).catch((error: unknown) => {
      console.error("staff join: audit", error instanceof Error ? error.message.slice(0, 120) : "unknown error");
    });
    return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.error("staff join", error instanceof Error ? error.message.slice(0, 120) : "unknown error");
    return NextResponse.json({ error: "That didn't save. Try again in a minute." }, { status: 500, headers: NO_STORE });
  }
}
