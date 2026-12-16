"use client";

import { useMemo, useState } from "react";
import type { BookingSlot } from "./PrivateSessionBooking";

// One month of a coach's open days (Bex, 11 Dec 2026: "put the available
// dates on the calendar ... they can pick the day and then the time"). Open
// days are buttons; every other day is greyed and can't be picked. The
// arrows only reach months that have open times.

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const LONG_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);
const pad = (n: number) => String(n).padStart(2, "0");

// The days of a month as ISO dates, with blanks before the 1st so the grid
// starts on a Monday.
export function monthCells(month: string): Array<string | null> {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`)];
}

export function SlotCalendar({ slots, selected, onSelect }: { slots: BookingSlot[]; selected: string | null; onSelect: (date: string) => void }) {
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const slot of slots) map.set(slot.date, (map.get(slot.date) ?? 0) + 1);
    return map;
  }, [slots]);
  const months = useMemo(() => [...new Set([...counts.keys()].map((date) => date.slice(0, 7)))].sort(), [counts]);
  const [index, setIndex] = useState(() => Math.max(0, selected ? months.indexOf(selected.slice(0, 7)) : 0));
  const month = months[Math.min(index, months.length - 1)];
  if (!month) return null;
  const cells = monthCells(month);

  return (
    <div className="slot-calendar">
      <div className="slot-calendar-head">
        <button type="button" className="slot-calendar-nav" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} aria-label="Previous month">‹</button>
        <p aria-live="polite">{MONTH.format(utc(`${month}-01`))}</p>
        <button type="button" className="slot-calendar-nav" onClick={() => setIndex((i) => Math.min(months.length - 1, i + 1))} disabled={index >= months.length - 1} aria-label="Next month">›</button>
      </div>
      <div className="slot-calendar-grid" role="group" aria-label={`Open days in ${MONTH.format(utc(`${month}-01`))}`}>
        {WEEKDAYS.map((day) => <span key={day} className="slot-calendar-weekday" aria-hidden="true">{day.slice(0, 1)}</span>)}
        {cells.map((date, i) => {
          if (!date) return <span key={`blank-${i}`} aria-hidden="true" />;
          const open = counts.get(date) ?? 0;
          const day = Number(date.slice(8));
          if (!open) return <span key={date} className="slot-calendar-day is-closed" aria-hidden="true">{day}</span>;
          return (
            <button
              key={date}
              type="button"
              className="slot-calendar-day is-open"
              aria-pressed={selected === date}
              aria-label={`${LONG_DAY.format(utc(date))}, ${open} open ${open === 1 ? "time" : "times"}`}
              onClick={() => onSelect(date)}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
