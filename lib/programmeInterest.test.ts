import { describe, expect, it } from "vitest";
import { parseProgrammeInterest } from "./programmeInterest";

describe("the waitlist form", () => {
  const base = { organizationSlug: "futprep", programSlug: "juniors", parentName: " TEST  Parent " };

  it("takes a name and an email or a phone, and nothing about the child", () => {
    expect(parseProgrammeInterest({ ...base, parentEmail: "Parent@Example.com", childName: "ignored" })).toEqual({ ok: true, value: { organizationSlug: "futprep", programSlug: "juniors", parentName: "TEST Parent", parentEmail: "parent@example.com", parentPhone: null } });
    expect(parseProgrammeInterest({ ...base, parentPhone: "242-555-0101" })).toMatchObject({ ok: true, value: { parentEmail: null, parentPhone: "242-555-0101" } });
  });

  it("refuses a missing name, no way to reach the parent, or a bad email, phone or slug", () => {
    expect(parseProgrammeInterest({ ...base, parentName: "", parentEmail: "a@example.com" })).toEqual({ ok: false, error: "Tell us your name." });
    expect(parseProgrammeInterest(base)).toMatchObject({ ok: false });
    expect(parseProgrammeInterest({ ...base, parentEmail: "not-an-email" })).toMatchObject({ ok: false });
    expect(parseProgrammeInterest({ ...base, parentPhone: "call me" })).toMatchObject({ ok: false });
    expect(parseProgrammeInterest({ ...base, programSlug: "../x", parentEmail: "a@example.com" })).toEqual({ ok: false, error: "Choose a programme." });
  });
});
