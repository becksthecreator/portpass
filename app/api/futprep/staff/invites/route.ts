import { NextResponse } from "next/server";
import { canManageFutprepTeam, currentFutprepStaffId, currentFutprepStaffName, currentFutprepStaffRole, isFutprepOwnerSession } from "@/app/futprep/staff-auth";
import { logAudit } from "@/db/audit";
import { createStaffInvite, decideStaffInvite, listOpenStaffInvites, listPendingStaffInvites, revokeStaffInvite } from "@/db/staffInvites";
import { bodyOf, readJson } from "@/lib/api/body";
import { rejectCrossSiteChange } from "@/lib/auth/sameOrigin";
import { cleanText, inviteLink, inviteRoleOf, MAX_OPEN_INVITES } from "@/lib/staffInvite";
import { bumpListings } from "@/lib/revalidate";

// Staff invite links (migration 202610280027), for Futprep's CEO and admin
// logins: make one for a named coach or helper, revoke an open one, and
// approve or reject one that was used. The PortPass owner can't make one or
// approve one (that would be giving a login), as with logins and PINs.
const OWNER_REFUSED = "Signed in as the PortPass owner, you can't invite or approve staff. Ask Futprep's CEO.";
const FUTPREP_ORG_ID = 1;

async function requireManager() {
  const role = await currentFutprepStaffRole();
  return role && canManageFutprepTeam(role) ? role : null;
}

async function everything() {
  const [open, pending] = await Promise.all([listOpenStaffInvites(), listPendingStaffInvites()]);
  return { open, pending, maxOpen: MAX_OPEN_INVITES };
}

export async function GET() {
  if (!(await requireManager())) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  try {
    return NextResponse.json(await everything(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("staff invites: list", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Could not load the invites." }, { status: 500 });
  }
}

const PostBody = bodyOf(["action", "id", "name", "role"]);

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteChange(request);
  if (crossSite) return crossSite;
  if (!(await requireManager())) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const read = await readJson(request, PostBody);
  if (!read.ok) return read.response;
  const body = read.value;
  const by = (await currentFutprepStaffName()) ?? "Futprep staff";

  try {
    if (body.action === "create") {
      if (await isFutprepOwnerSession()) return NextResponse.json({ error: OWNER_REFUSED }, { status: 403 });
      const name = cleanText(body.name, 120);
      if (!name) return NextResponse.json({ error: "Enter the person's name." }, { status: 400 });
      const role = inviteRoleOf(body.role);
      if (!role) return NextResponse.json({ error: "An invite is for a coach or a helper." }, { status: 400 });
      const invite = await createStaffInvite({ name, role, createdByStaffId: await currentFutprepStaffId() });
      await logAudit({ organizationId: FUTPREP_ORG_ID, action: "futprep.staff_invite_created", targetTable: "staff_invites", targetId: invite.id, after: { name, role, by } });
      // The link is shown this once; it is never stored or shown again.
      return NextResponse.json({ ok: true, link: inviteLink(new URL(request.url).origin, invite.token), ...(await everything()) }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
    }

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

    if (body.action === "revoke") {
      if (!(await revokeStaffInvite(id))) return NextResponse.json({ error: "That invite was already used, revoked or has expired." }, { status: 404 });
      await logAudit({ organizationId: FUTPREP_ORG_ID, action: "futprep.staff_invite_revoked", targetTable: "staff_invites", targetId: id, after: { by } });
      return NextResponse.json({ ok: true, ...(await everything()) });
    }

    if (body.action === "approve" || body.action === "reject") {
      const approve = body.action === "approve";
      if (approve && (await isFutprepOwnerSession())) return NextResponse.json({ error: OWNER_REFUSED }, { status: 403 });
      if (!(await decideStaffInvite(id, approve, by))) return NextResponse.json({ error: "That person isn't waiting for approval any more." }, { status: 404 });
      if (approve) bumpListings();
      return NextResponse.json({ ok: true, ...(await everything()) });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "TOO_MANY_INVITES") return NextResponse.json({ error: `There are already ${MAX_OPEN_INVITES} open invites. Revoke one, or wait for one to be used.` }, { status: 409 });
    console.error("staff invites: change", message ? message.slice(0, 120) : "unknown error");
    return NextResponse.json({ error: "Could not save that. Try again." }, { status: 500 });
  }

  return NextResponse.json({ error: "Invalid request." }, { status: 400 });
}
