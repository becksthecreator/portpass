import { beforeEach, describe, expect, it, vi } from "vitest";

// My times (private sessions PR 1): a coach posts and blocks their own open
// times. The coach comes from the login, never from the request.
const who = vi.hoisted(() => ({ account: "test-coach" as string | null, role: "coach" as string | null, coachId: 12 as number | null }));
const calls = vi.hoisted(() => ({ added: [] as Array<{ coachId: number; dates: string[]; times: string[]; location: string }>, taps: [] as Array<{ coachId: number; slotId: number; blocked: boolean }>, tapError: "" }));

vi.mock("@/app/futprep/staff/private-sessions/viewer", () => ({
  currentInboxViewer: vi.fn(async () => ({ account: who.account, viewer: { role: who.role, coachId: who.coachId } })),
}));
vi.mock("@/lib/futprepTerms", () => ({ nassauToday: () => "2026-12-16" }));
const away = vi.hoisted(() => ({ days: [] as string[] }));
vi.mock("@/db/coaches", () => ({ listCoachDaysAway: vi.fn(async () => away.days) }));
vi.mock("@/db/futprepLocations", () => ({ listPrivateSessionPlaces: vi.fn(async () => [{ id: 4, name: "TEST Lyford Cay field", area: null }]) }));
vi.mock("@/db/coachOpenTimes", () => ({
  addMyOpenTimes: vi.fn(async (input: { coachId: number; dates: string[]; times: string[]; location: string }) => {
    calls.added.push({ coachId: input.coachId, dates: input.dates, times: input.times, location: input.location });
    return { added: input.dates.length * input.times.length, awayDates: 0 };
  }),
  listMyOpenTimes: vi.fn(async () => []),
  setMyOpenTimeBlocked: vi.fn(async (input: { coachId: number; slotId: number; blocked: boolean }) => {
    if (calls.tapError) throw new Error(calls.tapError);
    calls.taps.push(input);
    return input.blocked ? "blocked" : "available";
  }),
}));

import { PATCH, POST } from "./route";

async function send(method: "POST" | "PATCH", body: unknown): Promise<Response> {
  const request = new Request("http://localhost/api/futprep/staff/my-times", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return method === "POST" ? POST(request) : PATCH(request);
}
const choice = { from: "2026-12-16", until: "2026-12-30", weekdays: [1, 3], times: ["9:00 AM", "4:00 PM"], skip: ["2026-12-23"], placeId: 4 };

beforeEach(() => {
  who.account = "test-coach";
  who.role = "coach";
  who.coachId = 12;
  calls.added = [];
  calls.taps = [];
  calls.tapError = "";
  away.days = [];
});

describe("My times: adding", () => {
  it("adds the signed-in coach's times on the chosen dates, at the chosen place", async () => {
    const response = await send("POST", choice);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ ok: true, added: 8 });
    expect(calls.added).toEqual([{ coachId: 12, dates: ["2026-12-16", "2026-12-21", "2026-12-28", "2026-12-30"], times: ["9:00 AM", "4:00 PM"], location: "TEST Lyford Cay field" }]);
  });

  // Codex, 16 Dec 2026: days away are left out before the cap, as on the page.
  it("leaves the coach's days away out of the dates and the 200 cap", async () => {
    away.days = ["2026-12-21"];
    expect((await send("POST", choice)).status).toBe(201);
    expect(calls.added[0]?.dates).toEqual(["2026-12-16", "2026-12-28", "2026-12-30"]);
    const big = { ...choice, until: "2027-01-05", weekdays: [0, 1, 2, 3, 4, 5, 6], times: ["7:00 AM", "8:00 AM", "9:00 AM", "10:00 AM", "11:00 AM", "12:00 PM", "1:00 PM", "2:00 PM", "3:00 PM", "4:00 PM"], skip: [] };
    away.days = [];
    expect((await send("POST", big)).status).toBe(400);
    away.days = ["2026-12-20"];
    expect((await send("POST", big)).status).toBe(201);
    expect(calls.added[1]?.dates).toHaveLength(20);
  });

  it("refuses times beyond 12 weeks, which Your times wouldn't show", async () => {
    expect((await send("POST", { ...choice, from: "2027-03-17", until: "2027-03-31" })).status).toBe(400);
    expect(calls.added).toEqual([]);
  });

  it("leaves the place to be agreed, and refuses a place that isn't one of Futprep's", async () => {
    expect((await send("POST", { ...choice, placeId: null })).status).toBe(201);
    expect(calls.added[0]?.location).toBe("");
    expect((await send("POST", { ...choice, placeId: 99 })).status).toBe(400);
    expect(calls.added).toHaveLength(1);
  });

  it("never takes a coach from the request, and refuses a bad choice", async () => {
    expect((await send("POST", { ...choice, coachId: 11 })).status).toBe(400);
    expect((await send("POST", { ...choice, times: ["9:15 AM"] })).status).toBe(400);
    expect((await send("POST", { ...choice, from: "2026-12-01" })).status).toBe(400);
    expect(calls.added).toEqual([]);
  });

  it("refuses a helper, a login with no coach profile, and no login", async () => {
    who.role = "helper";
    expect((await send("POST", choice)).status).toBe(403);
    who.role = "coach";
    who.coachId = null;
    expect((await send("POST", choice)).status).toBe(409);
    who.account = null;
    who.role = null;
    expect((await send("POST", choice)).status).toBe(401);
    expect(calls.added).toEqual([]);
  });
});

describe("My times: tap to block", () => {
  it("blocks and opens the signed-in coach's own time", async () => {
    expect(await (await send("PATCH", { slotId: 7, blocked: true })).json()).toEqual({ ok: true, status: "blocked" });
    expect(await (await send("PATCH", { slotId: 7, blocked: false })).json()).toEqual({ ok: true, status: "available" });
    expect(calls.taps).toEqual([{ coachId: 12, slotId: 7, blocked: true }, { coachId: 12, slotId: 7, blocked: false }]);
  });

  it("keeps a booked time locked, and says why for a missing, past or day-away time", async () => {
    calls.tapError = "SLOT_BOOKED";
    expect((await send("PATCH", { slotId: 7, blocked: true })).status).toBe(409);
    calls.tapError = "SLOT_NOT_FOUND";
    expect((await send("PATCH", { slotId: 7, blocked: true })).status).toBe(404);
    calls.tapError = "SLOT_PAST";
    expect((await send("PATCH", { slotId: 7, blocked: true })).status).toBe(409);
    calls.tapError = "SLOT_DAY_AWAY";
    expect((await send("PATCH", { slotId: 7, blocked: false })).status).toBe(409);
  });

  it("refuses another coach's id in the body and a bad slot", async () => {
    expect((await send("PATCH", { slotId: 7, blocked: true, coachId: 11 })).status).toBe(400);
    expect((await send("PATCH", { slotId: "7", blocked: "yes" })).status).toBe(400);
    expect((await send("PATCH", { slotId: 0, blocked: true })).status).toBe(400);
    expect(calls.taps).toEqual([]);
  });
});
