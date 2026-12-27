import { NextResponse } from "next/server";
import { currentFutprepActor, currentFutprepStaffRole } from "@/app/futprep/staff-auth";
import { clearFutprepAttendance, markFutprepAttendance } from "@/db/staff";
import { ensureDefaultLead } from "@/db/coachPay";

export async function POST(request: Request) {
  const role = await currentFutprepStaffRole();
  if (!role || role === "helper") return NextResponse.json({ error: "Staff access required." }, { status: 403 });

  const body = await request.json().catch(() => ({})) as {
    sessionId?: number;
    registrationId?: number;
    status?: string;
  };

  if (!Number.isInteger(body.sessionId) || !Number.isInteger(body.registrationId)) {
    return NextResponse.json({ error: "Invalid roster entry." }, { status: 400 });
  }
  if (!["present","absent","excused","late"].includes(body.status ?? "")) {
    return NextResponse.json({ error: "Invalid attendance status." }, { status: 400 });
  }

  // account_key, not display name: names change, the login identity
  // doesn't, and this is the column that becomes a real FK to auth.users
  // once the auth foundation (block C) lands. The PortPass owner is
  // "owner:<user id>".
  const markedBy = (await currentFutprepActor())?.key ?? role;

  try {
    await markFutprepAttendance({
      sessionId: Number(body.sessionId),
      registrationId: Number(body.registrationId),
      status: body.status as "present" | "absent" | "excused" | "late",
      markedBy,
    });
    // Brief 13: a session that's being marked happened, so its default lead
    // (Coach Bex for Lil Kickers and Kickers) is recorded as having coached
    // it unless staff already said who did. Never blocks the mark.
    await ensureDefaultLead(Number(body.sessionId), markedBy).catch((error) => console.error("default lead error", error));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Futprep attendance error", error);
    return NextResponse.json({ error: "Could not save attendance." }, { status: 500 });
  }
}

// "Tap again to undo": deletes the mark rather than writing a fifth
// status, since rosterForSession already treats a missing row as
// unmarked.
export async function DELETE(request: Request) {
  const role = await currentFutprepStaffRole();
  if (!role || role === "helper") return NextResponse.json({ error: "Staff access required." }, { status: 403 });

  const body = await request.json().catch(() => ({})) as {
    sessionId?: number;
    registrationId?: number;
  };
  if (!Number.isInteger(body.sessionId) || !Number.isInteger(body.registrationId)) {
    return NextResponse.json({ error: "Invalid roster entry." }, { status: 400 });
  }

  try {
    await clearFutprepAttendance({ sessionId: Number(body.sessionId), registrationId: Number(body.registrationId) });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Futprep attendance clear error", error);
    return NextResponse.json({ error: "Could not clear attendance." }, { status: 500 });
  }
}
