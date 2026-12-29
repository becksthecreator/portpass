import { describe, expect, it } from "vitest";
import { ownerRegistrationAlertEmail, type OwnerAlertFacts } from "./ownerAlert";

const facts = (over: Partial<OwnerAlertFacts> = {}): OwnerAlertFacts => ({
  businessName: "TEST Tutoring",
  className: "TEST Biology",
  registrationStatus: "pending",
  referenceCode: "PP-2027-AB12CD34",
  registrationUrl: "https://portpass.test/business/test-tutoring/registrations/42",
  ...over,
});

describe("the owner's new-registration email", () => {
  it("gives the business, the class, a place, the reference and the link", () => {
    const { subject, html } = ownerRegistrationAlertEmail(facts());
    expect(subject).toBe("TEST Tutoring: new registration · TEST Biology · PP-2027-AB12CD34");
    for (const text of ["TEST Tutoring", "TEST Biology", "PP-2027-AB12CD34", "A place, waiting for you to confirm", 'href="https://portpass.test/business/test-tutoring/registrations/42"']) expect(html).toContain(text);
    expect(html).not.toMatch(/waitlist/i);
  });

  it("says waitlist for a waitlist entry, and holds no place", () => {
    const { subject, html } = ownerRegistrationAlertEmail(facts({ registrationStatus: "waitlist" }));
    expect(subject).toContain("new waitlist place");
    expect(html).toContain("joined the waitlist");
    expect(html).toContain("No place is held yet");
  });

  it("escapes what the business typed", () => {
    const { html } = ownerRegistrationAlertEmail(facts({ businessName: "TEST <b>&", className: "<script>x</script>" }));
    expect(html).not.toContain("<script>");
    expect(html).toContain("TEST &lt;b&gt;&amp;");
  });

  it("never mentions cards, and says payment goes to the business", () => {
    const { html } = ownerRegistrationAlertEmail(facts());
    expect(html).not.toMatch(/card/i);
    expect(html).toContain("Payment goes to you directly");
  });
});
