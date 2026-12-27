import { describe, expect, it } from "vitest";
import { addDays, bySlotTime, endTimeFor, MAX_OPEN_TIMES, openTimeDates, readOpenTimesChoice, TIME_CHIPS } from "./openTimes";

// My times (private sessions PR 1): which dates and times a coach's chips make.
const TODAY = "2026-12-16"; // a Wednesday

describe("openTimeDates", () => {
  it("gives every chosen weekday from From to Until, both included, minus skipped dates", () => {
    // Mon (1) and Wed (3), 16 Dec to 30 Dec.
    expect(openTimeDates({ from: TODAY, until: "2026-12-30", weekdays: [1, 3] })).toEqual(["2026-12-16", "2026-12-21", "2026-12-23", "2026-12-28", "2026-12-30"]);
    expect(openTimeDates({ from: TODAY, until: "2026-12-30", weekdays: [1, 3], skip: ["2026-12-23", "2026-12-28"] })).toEqual(["2026-12-16", "2026-12-21", "2026-12-30"]);
  });

  it("counts Sunday as 0 and gives nothing for a backwards or unreal range", () => {
    expect(openTimeDates({ from: TODAY, until: "2026-12-20", weekdays: [0] })).toEqual(["2026-12-20"]);
    expect(openTimeDates({ from: "2026-12-30", until: TODAY, weekdays: [1] })).toEqual([]);
    expect(openTimeDates({ from: "2026-02-30", until: "2026-03-10", weekdays: [1] })).toEqual([]);
  });
});

describe("endTimeFor", () => {
  it("makes each open time an hour long, across noon too", () => {
    expect(endTimeFor("10:00 AM")).toBe("11:00 AM");
    expect(endTimeFor("11:00 AM")).toBe("12:00 PM");
    expect(endTimeFor("12:00 PM")).toBe("1:00 PM");
    expect(endTimeFor("7:00 PM")).toBe("8:00 PM");
  });
});

describe("readOpenTimesChoice", () => {
  const ok = { from: TODAY, until: "2026-12-30", weekdays: [1, 3], times: ["9:00 AM", "4:00 PM"], skip: ["2026-12-23"], placeId: 4 };

  it("takes a good choice and gives its dates", () => {
    const read = readOpenTimesChoice(ok, TODAY);
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.dates).toEqual(["2026-12-16", "2026-12-21", "2026-12-28", "2026-12-30"]);
      expect(read.value.placeId).toBe(4);
    }
    const noPlace = readOpenTimesChoice({ ...ok, placeId: null, skip: undefined }, TODAY);
    expect(noPlace.ok && noPlace.value.placeId).toBe(null);
  });

  it("refuses the past, a backwards range, more than 12 weeks ahead, and dates that aren't real", () => {
    expect(readOpenTimesChoice({ ...ok, from: "2026-12-15" }, TODAY)).toMatchObject({ ok: false, error: "Start today or later." });
    expect(readOpenTimesChoice({ ...ok, until: "2026-12-10" }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, until: addDays(TODAY, 84) }, TODAY)).toMatchObject({ ok: false, error: "Post up to 12 weeks ahead." });
    expect(readOpenTimesChoice({ ...ok, until: addDays(TODAY, 83) }, TODAY).ok).toBe(true);
    expect(readOpenTimesChoice({ ...ok, from: "2026-13-01" }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, skip: ["soon"] }, TODAY).ok).toBe(false);
  });

  // Codex, 16 Dec 2026: From could start at day +91, past what "Your times"
  // shows. Now the whole range is within 12 weeks of today.
  it("refuses a From and Until that start beyond 12 weeks from today", () => {
    expect(readOpenTimesChoice({ ...ok, from: addDays(TODAY, 91), until: addDays(TODAY, 100) }, TODAY)).toMatchObject({ ok: false, error: "Post up to 12 weeks ahead." });
    expect(readOpenTimesChoice({ ...ok, from: addDays(TODAY, 80), until: addDays(TODAY, 84) }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, from: addDays(TODAY, 77), until: addDays(TODAY, 83), weekdays: [0, 1, 2, 3, 4, 5, 6] }, TODAY).ok).toBe(true);
  });

  // Codex, 16 Dec 2026: the page leaves days away out of its count, so the
  // server leaves them out before the cap too. 21 days, one away, 10 times:
  // the page says 200, and the server takes it.
  it("leaves days away out before the 200 cap, as the page's count does", () => {
    const twentyOne = { ...ok, from: TODAY, until: addDays(TODAY, 20), weekdays: [0, 1, 2, 3, 4, 5, 6], times: TIME_CHIPS.slice(0, 10), skip: [] };
    expect(readOpenTimesChoice(twentyOne, TODAY).ok).toBe(false);
    const read = readOpenTimesChoice(twentyOne, TODAY, [addDays(TODAY, 5)]);
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.dates).toHaveLength(20);
      expect(read.dates).not.toContain(addDays(TODAY, 5));
    }
    expect(readOpenTimesChoice({ ...ok, until: "2026-12-21", weekdays: [1] }, TODAY, ["2026-12-21"])).toMatchObject({ ok: false, error: "You're away on all of those days." });
  });

  it("takes only the day numbers and the time chips on offer", () => {
    expect(readOpenTimesChoice({ ...ok, weekdays: [] }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, weekdays: [7] }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, weekdays: ["1"] }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, times: [] }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, times: ["9:15 AM"] }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, times: ["<b>9</b>"] }, TODAY).ok).toBe(false);
    expect(readOpenTimesChoice({ ...ok, placeId: "x" }, TODAY).ok).toBe(false);
  });

  it("refuses a choice whose days miss the range, and more than the cap", () => {
    expect(readOpenTimesChoice({ ...ok, until: "2026-12-17", weekdays: [1] }, TODAY)).toMatchObject({ ok: false, error: "Those days don't fall between From and Until." });
    const every = readOpenTimesChoice({ ...ok, until: addDays(TODAY, 83), weekdays: [0, 1, 2, 3, 4, 5, 6], times: [...TIME_CHIPS], skip: [] }, TODAY);
    expect(every.ok).toBe(false);
    expect(84 * TIME_CHIPS.length).toBeGreaterThan(MAX_OPEN_TIMES);
  });
});

describe("bySlotTime", () => {
  it("sorts by date, then the clock, though times are text", () => {
    const slots = [{ date: TODAY, startTime: "4:00 PM" }, { date: TODAY, startTime: "10:00 AM" }, { date: TODAY, startTime: "9:00 AM" }, { date: TODAY, startTime: "12:00 PM" }, { date: "2026-12-15", startTime: "5:00 PM" }];
    expect([...slots].sort(bySlotTime).map((s) => s.startTime)).toEqual(["5:00 PM", "9:00 AM", "10:00 AM", "12:00 PM", "4:00 PM"]);
  });
});
