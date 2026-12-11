import { describe, expect, it } from "vitest";
import { newRegistrationStaffEmail } from "./futprepRegistrationNotice";

const facts = { childName: "TEST Maya Example", programName: "Futprep Lil Kickers", termName: "Term 2", referenceCode: "FP-2027-ABCD1234", registrationStatus: "pending" };
const URL = "https://portpassbahamas.com/futprep/staff/admin";

describe("the new-registration email to Futprep's desk", () => {
  it("says the child's first name, the programme, the term and the reference, with a link to the staff list", () => {
    const { subject, html } = newRegistrationStaffEmail(facts, URL);
    expect(subject).toBe("New registration · FP-2027-ABCD1234 · Futprep Lil Kickers · Term 2");
    expect(html).toContain("<strong>TEST</strong>");
    expect(html).not.toContain("Maya Example");
    for (const text of ["FP-2027-ABCD1234", "Futprep Lil Kickers", "Term 2", URL]) expect(html).toContain(text);
  });

  it("names a waitlist place and a free taster for what they are", () => {
    expect(newRegistrationStaffEmail({ ...facts, registrationStatus: "waitlisted" }, URL).subject).toMatch(/^New waitlist place · /);
    expect(newRegistrationStaffEmail({ ...facts, registrationStatus: "trial" }, URL).subject).toMatch(/^New free taster · /);
  });

  it("escapes what a parent typed", () => {
    const { html } = newRegistrationStaffEmail({ ...facts, childName: "<b>x</b> Example" }, URL);
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("has no room for health, birthday or contact details: the facts carry none", () => {
    const { html } = newRegistrationStaffEmail(facts, URL);
    for (const word of ["allerg", "medic", "health", "emergency", "birthday", "@", "242-"]) expect(html.toLowerCase()).not.toContain(word);
  });
});
