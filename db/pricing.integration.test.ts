import { describe, expect, it } from "vitest";
import { annualCents } from "@/lib/pricingFormat";
import { getPlan, listAddons, listPlans, updatePlan } from "./pricing";

// The price list of record is data (billing brief, part 1). These read the
// seed straight from the database and check the public/proposed rules.
describe("pricing tables", () => {
  // Bex's price list of 30 Nov (202610280018): Free, Studio and Club, all
  // hidden until he says; the old four switched off, kept for the names on
  // old invoices; Wedding Desk private as before.
  it("has Free, Studio and Club in order, hidden for now, and keeps Wedding Desk private", async () => {
    const all = await listPlans({ fresh: true });
    expect(all.map((p) => p.code)).toEqual(["free", "studio", "club", "wedding_desk"]);
    expect((await listPlans({ fresh: true, publicOnly: true })).map((p) => p.code)).toEqual([]);
    const free = (await getPlan("free", { fresh: true }))!;
    expect(free.monthlyCents).toBe(0);
    expect(free.features).toContain("One class of up to 10 places");
    expect(free.features).toContain("Up to 50 booking requests a month");
    const studio = (await getPlan("studio", { fresh: true }))!;
    expect(studio.monthlyCents).toBe(7900);
    expect(annualCents(studio)).toBe(79000);
    const club = (await getPlan("club", { fresh: true }))!;
    expect(club.monthlyCents).toBe(14900);
    expect(annualCents(club)).toBe(149000);
    expect(club.features).toContain("Classes and terms");
  });

  it("switches the old plans off without deleting them", async () => {
    const all = await listPlans({ fresh: true, includeInactive: true });
    for (const code of ["solo", "growing", "business", "marketplace"]) {
      const plan = all.find((p) => p.code === code)!;
      expect(plan).toBeDefined();
      expect(plan.active).toBe(false);
      expect(plan.isPublic).toBe(false);
    }
  });

  it("lists on the plan cards only features with a screen (202610270003)", async () => {
    for (const plan of await listPlans({ fresh: true })) for (const gone of ["Availability", "Packages", "Per-staff reporting", "Priority support"]) expect(plan.features).not.toContain(gone);
  });

  it("hides Promote while it is proposed", async () => {
    const pub = await listAddons({ fresh: true, publicOnly: true });
    expect(pub.map((a) => a.code)).toEqual(["setup", "retainer", "extra_location"]);
    const all = await listAddons({ fresh: true });
    expect(all.filter((a) => a.group === "promote").every((a) => a.status === "proposed" && !a.isPublic)).toBe(true);
  });

  it("saves a price change and reverts it", async () => {
    const before = (await getPlan("studio", { fresh: true }))!;
    const changed = await updatePlan("studio", { monthlyCents: 8000 });
    expect(changed.monthlyCents).toBe(8000);
    const reverted = await updatePlan("studio", { monthlyCents: before.monthlyCents });
    expect(reverted.monthlyCents).toBe(7900);
  });
});
