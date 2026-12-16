// My times (private sessions PR 1, 16 Dec 2026): the signed-in coach's own
// open times. The coach id always comes from the login (the route), never
// from the request.
import { addDays, bySlotTime, endTimeFor, MAX_SPAN_DAYS } from "@/lib/openTimes";
import { nassauToday } from "@/lib/futprepTerms";
import { DAY_AWAY, isDayAway } from "./coaches";
import { futprepOrganizationId } from "./programs";
import { getSupabaseAdmin, throwIfSupabaseError } from "./supabase";

export type MyOpenTime = { id: number; date: string; startTime: string; endTime: string; status: "available" | "blocked" | "booked"; location: string };

async function assertFutprepCoach(coachId: number): Promise<void> {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from("coach_profiles").select("id").eq("id", coachId).eq("organization_id", await futprepOrganizationId()).eq("active", true).maybeSingle();
  throwIfSupabaseError(error, "Could not load the coach");
  if (!data) throw new Error("COACH_NOT_FOUND");
}

// The coach's times from today, for 12 weeks (as far as My times lets them
// post, so every time they save shows here), in clock order. A day away is
// shown on My days, not here.
export async function listMyOpenTimes(coachId: number, today: string = nassauToday()): Promise<MyOpenTime[]> {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from("coach_availability")
    .select("id,availability_date,start_time,end_time,status,location")
    .eq("coach_id", coachId)
    .gte("availability_date", today)
    .lte("availability_date", addDays(today, MAX_SPAN_DAYS));
  throwIfSupabaseError(error, "Could not load your open times");
  return (data ?? [])
    .filter((row) => !isDayAway({ status: String(row.status), start_time: String(row.start_time), end_time: String(row.end_time) }))
    .map((row) => ({ id: Number(row.id), date: String(row.availability_date), startTime: String(row.start_time), endTime: String(row.end_time), status: row.status as MyOpenTime["status"], location: String(row.location ?? "") }))
    .sort(bySlotTime);
}

// Adds an hour-long open time at each start time on each date. A date the
// coach is away and a time already posted are left alone. Returns how many
// were added and how many dates were skipped for a day away.
export async function addMyOpenTimes(input: { coachId: number; dates: string[]; times: string[]; location: string; actor: string }): Promise<{ added: number; awayDates: number }> {
  await assertFutprepCoach(input.coachId);
  const db = getSupabaseAdmin();
  const { data: away, error: awayError } = await db.from("coach_availability").select("availability_date")
    .eq("coach_id", input.coachId).eq("status", "blocked").eq("start_time", DAY_AWAY.start).eq("end_time", DAY_AWAY.end)
    .in("availability_date", input.dates);
  throwIfSupabaseError(awayError, "Could not load your days away");
  const awayDates = new Set((away ?? []).map((row) => String(row.availability_date)));
  const dates = input.dates.filter((date) => !awayDates.has(date));
  if (!dates.length) return { added: 0, awayDates: awayDates.size };
  const now = new Date().toISOString();
  const rows = dates.flatMap((date) => input.times.map((start) => ({
    coach_id: input.coachId, availability_date: date, start_time: start, end_time: endTimeFor(start),
    status: "available", location: input.location.trim().slice(0, 120), note: "", created_by: input.actor, updated_at: now,
  })));
  const { data, error } = await db.from("coach_availability").upsert(rows, { onConflict: "coach_id,availability_date,start_time,end_time", ignoreDuplicates: true }).select("id");
  throwIfSupabaseError(error, "Could not add your open times");
  return { added: (data ?? []).length, awayDates: awayDates.size };
}

// Tap to block or open one of the coach's own times again. A booked time is
// locked, a past one is left alone, and a time a day away closed opens with
// the day (on My days), not here.
export async function setMyOpenTimeBlocked(input: { coachId: number; slotId: number; blocked: boolean; today?: string }): Promise<MyOpenTime["status"]> {
  // As when adding: Futprep's active coaches only (Security, 16 Dec 2026).
  await assertFutprepCoach(input.coachId);
  const db = getSupabaseAdmin();
  const { data: slot, error } = await db.from("coach_availability").select("id,availability_date,start_time,end_time,status,note").eq("id", input.slotId).eq("coach_id", input.coachId).maybeSingle();
  throwIfSupabaseError(error, "Could not load the time");
  if (!slot || isDayAway({ status: String(slot.status), start_time: String(slot.start_time), end_time: String(slot.end_time) })) throw new Error("SLOT_NOT_FOUND");
  if (slot.status === "booked") throw new Error("SLOT_BOOKED");
  if (String(slot.availability_date) < (input.today ?? nassauToday())) throw new Error("SLOT_PAST");
  if (!input.blocked && slot.note === DAY_AWAY.note) throw new Error("SLOT_DAY_AWAY");
  const from = input.blocked ? "available" : "blocked";
  const to = input.blocked ? "blocked" : "available";
  if (slot.status === to) return to;
  // Only from the state just read, so a time booked in the meantime stays booked.
  const { data: changed, error: updateError } = await db.from("coach_availability").update({ status: to, updated_at: new Date().toISOString() })
    .eq("id", input.slotId).eq("coach_id", input.coachId).eq("status", from).select("id");
  throwIfSupabaseError(updateError, "Could not save the time");
  if (!changed?.length) throw new Error("SLOT_BOOKED");
  return to;
}
