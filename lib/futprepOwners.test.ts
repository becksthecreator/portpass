import { describe, expect, it } from "vitest";
import { buildOwnersView, weekAround, type OwnerPrivateSession, type OwnerRegistration, type OwnerSession } from "./futprepOwners";

const TODAY = "2026-12-16"; // a Wednesday

function reg(over: Partial<OwnerRegistration> = {}): OwnerRegistration {
  return { program_slug: "juniors", program_name: "Juniors", term_id: 2, child_name: "TEST Child", registration_status: "confirmed", payment_status: "pending", amount_due_cents: 34000, paid_cents: 0, ...over };
}
function session(over: Partial<OwnerSession> = {}): OwnerSession {
  return { id: 1, program_slug: "juniors", program_name: "Juniors", term_id: 2, term_name: "Term 2", session_date: "2026-12-17", start_time: "4:00 PM", location: "Lyford Cay field", status: "scheduled", registered: 12, is_taster: false, ...over };
}
function priv(over: Partial<OwnerPrivateSession> = {}): OwnerPrivateSession {
  return { id: 9, requested_date: "2026-12-18", requested_start_time: "10:00 AM", duration_minutes: 60, status: "accepted", child_name: "TEST Kid", assigned_coach_name: "TEST Coach", preferred_coach_name: null, location_id: 1, location_name: "Lyford Cay", location_preference: "", payment_status: "unpaid", price_cents: 8000, paid_cents: 0, ...over };
}
const PLACES = [
  { slug: "juniors", locationId: 1, locationName: "Lyford Cay" },
  { slug: "east", locationId: 2, locationName: "St. Andrew's" },
];

function build(over: Partial<Parameters<typeof buildOwnersView>[0]> = {}) {
  return buildOwnersView({ today: TODAY, registrations: [], sessions: [session()], privates: [], programPlaces: PLACES, locationId: null, ...over });
}

describe("weekAround", () => {
  it("runs Monday to Sunday, also when today is a Sunday", () => {
    expect(weekAround(TODAY)).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekAround("2026-12-20")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekAround("2026-12-14")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
  });
});

describe("buildOwnersView: registered, paid and owes", () => {
  it("counts registered, paid and owing per programme and place, with balances", () => {
    const view = build({
      registrations: [
        reg({ child_name: "A", payment_status: "paid", paid_cents: 34000 }),
        reg({ child_name: "B", payment_status: "partial", paid_cents: 10000 }),
        reg({ child_name: "C", registration_status: "pending_details" }),
        reg({ child_name: "D", registration_status: "trial", amount_due_cents: 0 }),
        reg({ child_name: "E", payment_status: "waived" }),
      ],
    });
    expect(view.programmes).toEqual([
      { key: "juniors:2", program: "Juniors", term: "Term 2", place: "Lyford Cay", registered: 4, trials: 1, paid: 1, owing: 2, owedCents: 24000 + 34000 },
    ]);
    expect(view.owes.map((o) => [o.child, o.balanceCents])).toEqual([["C", 34000], ["B", 24000]]);
    expect(view.totals).toEqual({ registered: 4, paid: 1, owing: 2, owedCents: 58000 });
  });

  it("counts nothing when no term is live", () => {
    const view = build({ sessions: [], registrations: [reg({ term_id: 1, child_name: "Old" })] });
    expect(view.programmes).toEqual([]);
    expect(view.owes).toEqual([]);
    expect(view.totals.registered).toBe(0);
  });

  it("leaves out registrations from terms that are not live", () => {
    const view = build({ registrations: [reg({ term_id: 1, child_name: "Old" }), reg({ child_name: "New" })] });
    expect(view.totals.registered).toBe(1);
    expect(view.owes.map((o) => o.child)).toEqual(["New"]);
  });

  it("adds an unpaid private session from the day after it, not today's or one ahead", () => {
    const view = build({
      privates: [
        priv({ id: 1, requested_date: "2026-12-15", child_name: "Past", paid_cents: 3000 }),
        priv({ id: 2, requested_date: "2026-12-19", child_name: "Ahead" }),
        priv({ id: 5, requested_date: "2026-12-16", child_name: "Today" }),
        priv({ id: 3, requested_date: "2026-12-10", child_name: "Paid", payment_status: "paid", paid_cents: 8000 }),
        priv({ id: 4, requested_date: "2026-12-10", child_name: "Declined", status: "declined" }),
      ],
    });
    expect(view.owes).toEqual([{ key: "p:1", child: "Past", what: "Private session, 2026-12-15", place: "Lyford Cay", balanceCents: 5000 }]);
  });

  it("carries no contact, health or emergency field into its output", () => {
    const view = build({ registrations: [reg()], privates: [priv({ requested_date: "2026-12-15" })] });
    const text = JSON.stringify(view);
    for (const word of ["phone", "email", "allerg", "medical", "medication", "emergency", "parent"]) expect(text.toLowerCase()).not.toContain(word);
  });
});

describe("buildOwnersView: this week", () => {
  it("lists the week's scheduled classes and accepted private sessions by day and time", () => {
    const view = build({
      sessions: [
        session({ id: 1, session_date: "2026-12-17", start_time: "4:00 PM" }),
        session({ id: 2, session_date: "2026-12-17", start_time: "9:00 AM", program_name: "Lil Kickers", program_slug: "lil-kickers", registered: 8 }),
        session({ id: 3, session_date: "2026-12-21" }),
        session({ id: 4, session_date: "2026-12-16", status: "cancelled" }),
      ],
      privates: [priv(), priv({ id: 10, status: "pending" })],
    });
    const thursday = view.week.find((d) => d.date === "2026-12-17")!;
    expect(thursday.classes.map((c) => [c.time, c.program, c.expected])).toEqual([["9:00 AM", "Lil Kickers", 8], ["4:00 PM", "Juniors", 12]]);
    expect(view.week.find((d) => d.date === "2026-12-16")!.classes).toEqual([]);
    expect(view.week.flatMap((d) => d.classes).map((c) => c.key)).not.toContain("s:3");
    expect(view.week.find((d) => d.date === "2026-12-18")!.privates).toEqual([
      { key: "p:9", time: "10:00 AM", minutes: 60, child: "TEST Kid", coach: "TEST Coach", place: "Lyford Cay" },
    ]);
    expect(view.waitingRequests).toBe(1);
  });

  it("sorts 24-hour times with seconds by the clock", () => {
    const view = build({ sessions: [session({ id: 1, start_time: "16:00:00" }), session({ id: 2, start_time: "09:30" })] });
    expect(view.week.find((d) => d.date === "2026-12-17")!.classes.map((c) => c.key)).toEqual(["s:2", "s:1"]);
  });
});

describe("buildOwnersView: one place", () => {
  it("keeps only that place's programmes, classes, private sessions and balances", () => {
    const view = build({
      locationId: 2,
      sessions: [session({ id: 1 }), session({ id: 2, program_slug: "east", program_name: "East Juniors", term_id: 2 })],
      registrations: [reg({ child_name: "West" }), reg({ program_slug: "east", program_name: "East Juniors", child_name: "EastKid" })],
      privates: [priv({ id: 1 }), priv({ id: 2, location_id: 2, location_name: "St. Andrew's" }), priv({ id: 3, location_id: null, location_name: null, location_preference: "Our garden" })],
    });
    expect(view.programmes.map((p) => [p.program, p.place])).toEqual([["East Juniors", "St. Andrew's"]]);
    expect(view.owes.map((o) => o.child)).toEqual(["EastKid"]);
    const thursday = view.week.find((d) => d.date === "2026-12-17")!;
    expect(thursday.classes.map((c) => c.key)).toEqual(["s:2"]);
    expect(view.week.flatMap((d) => d.privates).map((p) => p.key)).toEqual(["p:2"]);
  });

  it("names a programme with no place by its sessions' place, else says so", () => {
    const view = build({
      programPlaces: [],
      sessions: [session({ location: "Old field" })],
      registrations: [reg(), reg({ program_slug: "camp", program_name: "Camp", child_name: "Z" })],
    });
    expect(view.programmes.map((p) => p.place).sort()).toEqual(["No place set", "Old field"]);
  });
});
