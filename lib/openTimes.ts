// My times (private sessions PR 1, 16 Dec 2026): a coach posts their own
// open times from chips. Pure, so the page's live count, the API and the
// tests agree on which dates and times a choice makes.
import { clockMinutes } from "./coachPay";

// The start times a coach can tap, on the hour, 7 AM to 7 PM. Each open time
// is an hour long. The parent picks 30 or 60 minutes when booking.
export const TIME_CHIPS = ["7:00 AM", "8:00 AM", "9:00 AM", "10:00 AM", "11:00 AM", "12:00 PM", "1:00 PM", "2:00 PM", "3:00 PM", "4:00 PM", "5:00 PM", "6:00 PM", "7:00 PM"] as const;
export const SLOT_MINUTES = 60;
// Until can be at most 12 weeks from today, so every saved time shows in
// "Your times" (Codex, 16 Dec 2026). Parents see 30 days ahead.
export const MAX_SPAN_DAYS = 83;
// One save makes at most this many open times.
export const MAX_OPEN_TIMES = 200;
// Sunday first, as Date.getUTCDay() counts them.
export const DAY_CHIPS = [
  { day: 1, label: "Mon" }, { day: 2, label: "Tue" }, { day: 3, label: "Wed" }, { day: 4, label: "Thu" },
  { day: 5, label: "Fri" }, { day: 6, label: "Sat" }, { day: 0, label: "Sun" },
] as const;

export function isRealDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const at = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(at.valueOf()) && at.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, days: number): string {
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

// "10:00 AM" becomes "11:00 AM", the end of an hour-long open time.
export function endTimeFor(start: string): string {
  const minutes = (clockMinutes(start) ?? 0) + SLOT_MINUTES;
  const hours = Math.floor(minutes / 60) % 24;
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hours % 12 === 0 ? 12 : hours % 12}:${mins} ${hours < 12 ? "AM" : "PM"}`;
}

// Every date from `from` to `until` (both included) that falls on one of
// the weekdays, minus the skipped dates.
export function openTimeDates(input: { from: string; until: string; weekdays: readonly number[]; skip?: readonly string[] }): string[] {
  if (!isRealDate(input.from) || !isRealDate(input.until) || input.until < input.from) return [];
  const days = new Set(input.weekdays);
  const skip = new Set(input.skip ?? []);
  const dates: string[] = [];
  for (let date = input.from, i = 0; date <= input.until && i <= MAX_SPAN_DAYS; date = addDays(date, 1), i++) {
    if (days.has(new Date(`${date}T12:00:00Z`).getUTCDay()) && !skip.has(date)) dates.push(date);
  }
  return dates;
}

export type OpenTimesChoice = { from: string; until: string; weekdays: number[]; times: string[]; skip: string[]; placeId: number | null };

// Checks a choice sent to the API. The coach comes from the login, never
// from here. `away` is the coach's days away: they get no times, so they are
// left out before the cap, as the page's live count leaves them out (Codex,
// 16 Dec 2026).
export function readOpenTimesChoice(body: Record<string, unknown>, today: string, away: readonly string[] = []): { ok: true; value: OpenTimesChoice; dates: string[] } | { ok: false; error: string } {
  const { from, until } = body;
  if (!isRealDate(from) || !isRealDate(until)) return { ok: false, error: "Choose a From and an Until date." };
  if (from < today) return { ok: false, error: "Start today or later." };
  if (until < from) return { ok: false, error: "Until must be on or after From." };
  if (until > addDays(today, MAX_SPAN_DAYS)) return { ok: false, error: "Post up to 12 weeks ahead." };
  const weekdays = Array.isArray(body.weekdays) ? body.weekdays : [];
  if (!weekdays.length || weekdays.length > 7 || !weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return { ok: false, error: "Choose at least one day." };
  const times = Array.isArray(body.times) ? body.times : [];
  if (!times.length || times.length > TIME_CHIPS.length || !times.every((t) => (TIME_CHIPS as readonly unknown[]).includes(t))) return { ok: false, error: "Choose at least one time." };
  const skip = body.skip === undefined ? [] : Array.isArray(body.skip) ? body.skip : null;
  if (!skip || skip.length > 100 || !skip.every(isRealDate)) return { ok: false, error: "Check the dates to skip." };
  const placeId = body.placeId === null || body.placeId === undefined ? null : Number(body.placeId);
  if (placeId !== null && (!Number.isInteger(placeId) || placeId < 1)) return { ok: false, error: "Choose a place." };
  const value: OpenTimesChoice = { from, until, weekdays: [...new Set(weekdays as number[])], times: [...new Set(times as string[])], skip: [...new Set(skip as string[])], placeId };
  const inRange = openTimeDates(value);
  if (!inRange.length) return { ok: false, error: "Those days don't fall between From and Until." };
  const awayDays = new Set(away);
  const dates = inRange.filter((date) => !awayDays.has(date));
  if (!dates.length) return { ok: false, error: "You're away on all of those days." };
  if (dates.length * value.times.length > MAX_OPEN_TIMES) return { ok: false, error: `That's more than ${MAX_OPEN_TIMES} open times. Choose fewer days or times.` };
  return { ok: true, value, dates };
}

// Date first, then the clock: "9:00 AM" before "10:00 AM", though both are text.
export function bySlotTime<T extends { date: string; startTime: string }>(a: T, b: T): number {
  return a.date.localeCompare(b.date) || (clockMinutes(a.startTime) ?? 24 * 60) - (clockMinutes(b.startTime) ?? 24 * 60);
}
