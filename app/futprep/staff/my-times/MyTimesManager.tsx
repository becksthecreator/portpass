"use client";

import { useEffect, useMemo, useState } from "react";
import { addDays, DAY_CHIPS, MAX_OPEN_TIMES, MAX_SPAN_DAYS, openTimeDates, TIME_CHIPS } from "@/lib/openTimes";
import type { MyOpenTime } from "@/db/coachOpenTimes";
import "./my-times.css";

type Place = { id: number; name: string };

const dayLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
// The last place a coach chose, on this phone only (HQ, 15 Dec 2026: "remember
// the last place used" is enough, no new column).
const PLACE_KEY = "futprep-my-times-place";

// My times (private sessions PR 1): pick days, times and dates, see the
// count, add. Then tap a time to block it or open it again. Booked times
// are locked. The server takes the coach from the login.
export function MyTimesManager({ initial, places, workingDays, daysAway = [], today }: { initial: MyOpenTime[]; places: Place[]; workingDays: number[]; daysAway?: string[]; today: string }) {
  const [times, setTimes] = useState(initial);
  const [weekdays, setWeekdays] = useState<number[]>(workingDays);
  const [chosenTimes, setChosenTimes] = useState<string[]>([]);
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState(addDays(today, 27));
  const [skip, setSkip] = useState<string[]>([]);
  const [place, setPlace] = useState<string>("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(PLACE_KEY);
    if (saved && places.some((p) => String(p.id) === saved)) setPlace(saved);
  }, [places]);

  const allDates = useMemo(() => openTimeDates({ from, until, weekdays }), [from, until, weekdays]);
  // A day away gets no times, so it is left out of the count and shown as away.
  const dates = allDates.filter((d) => !skip.includes(d) && !daysAway.includes(d));
  const count = dates.length * chosenTimes.length;
  const tooMany = count > MAX_OPEN_TIMES;

  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  async function call(method: "POST" | "PATCH", payload: Record<string, unknown>) {
    setError("");
    setMessage("");
    setBusy(true);
    const response = await fetch("/api/futprep/staff/my-times", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(() => null);
    const data = response ? ((await response.json().catch(() => ({}))) as Record<string, unknown>) : { error: "No connection. Try again." };
    setBusy(false);
    if (!response?.ok) {
      setError(typeof data.error === "string" ? data.error : "Could not save.");
      return null;
    }
    return data;
  }

  async function add() {
    const data = await call("POST", { from, until, weekdays, times: chosenTimes, skip: skip.filter((d) => allDates.includes(d)), placeId: place ? Number(place) : null });
    if (!data) return;
    window.localStorage.setItem(PLACE_KEY, place);
    setTimes(data.times as MyOpenTime[]);
    const added = Number(data.added ?? 0);
    const away = Number(data.awayDates ?? 0);
    setMessage(`${added} open ${added === 1 ? "time" : "times"} added.${away ? ` ${away} ${away === 1 ? "day was" : "days were"} skipped: you're away.` : ""}${added < count - away * chosenTimes.length ? " Times you'd already posted were left as they were." : ""}`);
    setChosenTimes([]);
    setSkip([]);
  }

  async function tap(slot: MyOpenTime) {
    const data = await call("PATCH", { slotId: slot.id, blocked: slot.status === "available" });
    if (!data) return;
    setTimes((list) => list.map((t) => (t.id === slot.id ? { ...t, status: data.status as MyOpenTime["status"] } : t)));
    setMessage(`${dayLabel(slot.date)}, ${slot.startTime} ${data.status === "blocked" ? "is blocked" : "is open again"}.`);
  }

  const byDate = useMemo(() => {
    const groups = new Map<string, MyOpenTime[]>();
    for (const t of times) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);
    return [...groups.entries()];
  }, [times]);

  return (
    <div className="team-manager my-times">
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="coach-manager-message" role="status">{message}</p>}

      <section className="team-manager-card my-times-card" aria-labelledby="add-times">
        <div><span>Parents pick from these</span><h2 id="add-times">Add open times</h2><p>Each time is an hour. Parents choose 30 or 60 minutes when they book, and see times up to 30 days ahead.</p></div>

        <fieldset className="my-times-chips">
          <legend>Days</legend>
          {DAY_CHIPS.map(({ day, label }) => (
            <button key={day} type="button" aria-pressed={weekdays.includes(day)} onClick={() => setWeekdays((w) => toggle(w, day))}>{label}</button>
          ))}
        </fieldset>

        <fieldset className="my-times-chips">
          <legend>Start times</legend>
          {TIME_CHIPS.map((time) => (
            <button key={time} type="button" aria-pressed={chosenTimes.includes(time)} onClick={() => setChosenTimes((t) => toggle(t, time))}>{time}</button>
          ))}
        </fieldset>

        <div className="my-times-range">
          <label><span>From</span><input type="date" value={from} min={today} max={addDays(today, MAX_SPAN_DAYS)} onChange={(e) => setFrom(e.target.value)} /></label>
          <label><span>Until</span><input type="date" value={until} min={from} max={addDays(today, MAX_SPAN_DAYS)} onChange={(e) => setUntil(e.target.value)} /></label>
        </div>

        {allDates.length > 0 && (
          <fieldset className="my-times-chips my-times-skip">
            <legend>Tap a date to skip it</legend>
            {allDates.map((date) => (
              daysAway.includes(date)
                ? <button key={date} type="button" className="is-away" disabled aria-pressed={false}>{dayLabel(date)} · away</button>
                : <button key={date} type="button" aria-pressed={!skip.includes(date)} onClick={() => setSkip((s) => toggle(s, date))}>{dayLabel(date)}</button>
            ))}
          </fieldset>
        )}

        <label className="my-times-place"><span>Place</span>
          <select value={place} onChange={(e) => setPlace(e.target.value)}>
            <option value="">To be agreed with the parent</option>
            {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>

        <p className="my-times-count" aria-live="polite">
          {count === 0 ? "Choose days and start times." : `${count} open ${count === 1 ? "time" : "times"}: ${dates.length} ${dates.length === 1 ? "day" : "days"} × ${chosenTimes.length} ${chosenTimes.length === 1 ? "time" : "times"}.`}
          {tooMany && ` That's more than ${MAX_OPEN_TIMES}: choose fewer.`}
        </p>
        <div className="team-manager-actions">
          <button type="button" className="primary-button" disabled={busy || count === 0 || tooMany} onClick={add}>{count > 0 && !tooMany ? `Add ${count} open ${count === 1 ? "time" : "times"}` : "Add open times"}</button>
        </div>
      </section>

      <section className="team-manager-card my-times-card" aria-labelledby="your-times">
        <div><span>Tap to block or open again</span><h2 id="your-times">Your times</h2><p>A blocked time can&rsquo;t be picked. A booked time is locked: ask the desk to move it.</p></div>
        {byDate.length === 0 ? (
          <p className="team-manager-hint">No open times yet.</p>
        ) : (
          <ul className="my-times-list">
            {byDate.map(([date, list]) => (
              <li key={date}>
                <strong>{dayLabel(date)}</strong>
                <div className="my-times-slots">
                  {list.map((slot) => (
                    <button key={slot.id} type="button" className={`is-${slot.status}`} disabled={busy || slot.status === "booked"} aria-pressed={slot.status === "available"} onClick={() => tap(slot)}
                      aria-label={`${dayLabel(date)}, ${slot.startTime}: ${slot.status === "available" ? "open, tap to block" : slot.status === "blocked" ? "blocked, tap to open" : "booked, locked"}`}>
                      {slot.startTime}<small>{slot.status === "available" ? "Open" : slot.status === "blocked" ? "Blocked" : "Booked"}</small>
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
