import { NextResponse } from "next/server";
import { currentInboxViewer } from "@/app/futprep/staff/private-sessions/viewer";
import { listCoachDaysAway } from "@/db/coaches";
import { addMyOpenTimes, listMyOpenTimes, setMyOpenTimeBlocked } from "@/db/coachOpenTimes";
import { listPrivateSessionPlaces } from "@/db/futprepLocations";
import { bodyOf, readJson } from "@/lib/api/body";
import { nassauToday } from "@/lib/futprepTerms";
import { readOpenTimesChoice } from "@/lib/openTimes";

// My times (private sessions PR 1, 16 Dec 2026): a coach posts their own
// open times from chips, and taps one to block or open it again. Like My
// days, the coach comes from the signed-in login, never from the request,
// so nobody can change another coach's times here.
const AddBody = bodyOf(["from", "until", "weekdays", "times", "skip", "placeId"]);
const TapBody = bodyOf(["slotId", "blocked"]);

async function signedInCoach(): Promise<{ ok: false; error: NextResponse } | { ok: true; account: string; coachId: number }> {
  const { account, viewer } = await currentInboxViewer();
  if (!account || !viewer.role) return { ok: false, error: NextResponse.json({ error: "Sign in again." }, { status: 401 }) };
  if (viewer.role === "helper") return { ok: false, error: NextResponse.json({ error: "Helpers don't take private sessions." }, { status: 403 }) };
  if (viewer.coachId === null) return { ok: false, error: NextResponse.json({ error: "Your login isn't linked to a coach profile yet. Ask Alex to link it on Coach pay." }, { status: 409 }) };
  return { ok: true, account, coachId: viewer.coachId };
}

export async function POST(request: Request) {
  const who = await signedInCoach();
  if (!who.ok) return who.error;
  const read = await readJson(request, AddBody);
  if (!read.ok) return read.response;

  try {
    // Days away are left out before the 200 cap, as on the page.
    const choice = readOpenTimesChoice(read.value, nassauToday(), await listCoachDaysAway(who.coachId));
    if (!choice.ok) return NextResponse.json({ error: choice.error }, { status: 400 });
    // The place is one of Futprep's private-session places, by id; no free text.
    let location = "";
    if (choice.value.placeId !== null) {
      const place = (await listPrivateSessionPlaces()).find((p) => p.id === choice.value.placeId);
      if (!place) return NextResponse.json({ error: "Choose a place." }, { status: 400 });
      location = place.name;
    }
    const result = await addMyOpenTimes({ coachId: who.coachId, dates: choice.dates, times: choice.value.times, location, actor: who.account });
    return NextResponse.json({ ok: true, ...result, times: await listMyOpenTimes(who.coachId) }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "COACH_NOT_FOUND") return NextResponse.json({ error: "Your coach profile wasn't found." }, { status: 404 });
    console.error("my times add error", error);
    return NextResponse.json({ error: "Could not add your times." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const who = await signedInCoach();
  if (!who.ok) return who.error;
  const read = await readJson(request, TapBody);
  if (!read.ok) return read.response;
  const slotId = Number(read.value.slotId);
  if (!Number.isInteger(slotId) || slotId < 1 || typeof read.value.blocked !== "boolean") return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  try {
    const status = await setMyOpenTimeBlocked({ coachId: who.coachId, slotId, blocked: read.value.blocked });
    return NextResponse.json({ ok: true, status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "SLOT_NOT_FOUND") return NextResponse.json({ error: "That time wasn't found." }, { status: 404 });
    if (message === "SLOT_BOOKED") return NextResponse.json({ error: "That time is booked. Ask the desk to move it." }, { status: 409 });
    if (message === "SLOT_PAST") return NextResponse.json({ error: "That time has passed." }, { status: 409 });
    if (message === "SLOT_DAY_AWAY") return NextResponse.json({ error: "You're away that day. Open the day again on My days." }, { status: 409 });
    console.error("my times tap error", error);
    return NextResponse.json({ error: "Could not save the time." }, { status: 500 });
  }
}
