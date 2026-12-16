import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { byDateAndTime, cleanExtraChildren, countWord, extraChildrenNote, startMinutes, timeLabel } from "./privateSessionForm";
import { monthCells } from "@/app/futprep/coaches/SlotCalendar";

describe("the easy private session form", () => {
  it("shows a coach's typed times the same way", () => {
    expect(timeLabel("10:00 AM")).toBe("10:00 AM");
    expect(timeLabel("12:00 pm")).toBe("12:00 PM");
    expect(timeLabel("10:00")).toBe("10:00 AM");
    expect(timeLabel("14:30")).toBe("2:30 PM");
    expect(timeLabel("00:15")).toBe("12:15 AM");
    expect(timeLabel("12:00:00")).toBe("12:00 PM");
    expect(timeLabel("after school")).toBe("after school");
  });

  it("starts the month on a Monday", () => {
    const december = monthCells("2026-12");
    expect(december.slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(december.filter(Boolean)).toHaveLength(31);
    expect(monthCells("2027-02").filter(Boolean)).toHaveLength(28);
  });

  it("takes up to three more children, a name and an age each", () => {
    expect(cleanExtraChildren(undefined)).toEqual([]);
    expect(cleanExtraChildren([{ name: "  Sam  ", age: "7" }])).toEqual([{ name: "Sam", age: 7 }]);
    expect(cleanExtraChildren([{ name: "", age: "" }])).toEqual([]);
    expect(cleanExtraChildren([{ name: "Sam", age: "" }])).toBeNull();
    expect(cleanExtraChildren([{ name: "Sam", age: 19 }])).toBeNull();
    expect(cleanExtraChildren("Sam")).toBeNull();
    expect(cleanExtraChildren(Array.from({ length: 4 }, () => ({ name: "Kid", age: 5 })))).toBeNull();
  });

  it("tells the coach who else is coming, and never sets a price for them", () => {
    expect(extraChildrenNote([])).toBe("");
    expect(extraChildrenNote([{ name: "Sam", age: 7 }, { name: "Ava", age: 5 }])).toBe("Also coming: Sam (7), Ava (5). 3 children in all: the coach confirms the price for three.");
    expect(extraChildrenNote([{ name: "Sam", age: 7 }])).not.toMatch(/\$/);
    expect(countWord(2)).toBe("two");
  });

  it("is the one booking form: the coaches page links to it, with no drawer of slots (Bex, 12 Dec 2026)", () => {
    const page = readFileSync("app/futprep/coaches/page.tsx", "utf8");
    expect(page).not.toMatch(/PrivateSessionBooking/);
    expect(page).toContain("BOOKING_PATH");
    expect(page).not.toMatch(/start_time\}–\{slot\.end_time/);
  });

  it("puts a day's times in clock order, though they are stored as text", () => {
    const slots = [
      { date: "2026-12-14", time: "4:00 PM" }, { date: "2026-12-14", time: "10:00 AM" },
      { date: "2026-12-14", time: "9:00 AM" }, { date: "2026-12-14", time: "12:00 PM" },
      { date: "2026-12-11", time: "5:30 PM" }, { date: "2026-12-14", time: "13:15" },
    ];
    const sorted = [...slots].sort(byDateAndTime((s) => s.date, (s) => s.time)).map((s) => s.time);
    expect(sorted).toEqual(["5:30 PM", "9:00 AM", "10:00 AM", "12:00 PM", "13:15", "4:00 PM"]);
    expect(startMinutes("12:00 AM")).toBe(0);
    expect(startMinutes("whenever")).toBe(24 * 60);
  });
});
