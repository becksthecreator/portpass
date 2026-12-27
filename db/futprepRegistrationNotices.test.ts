import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./privateSessionNotices", () => ({ ownerAndAdminEmails: vi.fn(async () => [] as string[]) }));
vi.mock("@/lib/auth/env", () => ({ platformOwnerEmails: vi.fn(() => [] as string[]) }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => "sent"), escapeHtml: (value: string) => value }));
vi.mock("./growth", () => ({ logMessage: vi.fn(async () => undefined) }));

import { ownerAndAdminEmails } from "./privateSessionNotices";
import { platformOwnerEmails } from "@/lib/auth/env";
import { sendEmail } from "@/lib/email";
import { logMessage } from "./growth";
import { newRegistrationRecipients, notifyStaffOfNewRegistration, TEMPLATE_STAFF_NEW_REGISTRATION } from "./futprepRegistrationNotices";

const facts = { childName: "TEST Child", programName: "Futprep Kickers", termName: "Term 2", referenceCode: "FP-2027-TEST0001", registrationStatus: "pending" };

beforeEach(() => {
  vi.mocked(ownerAndAdminEmails).mockReset().mockResolvedValue([]);
  vi.mocked(platformOwnerEmails).mockReset().mockReturnValue([]);
  vi.mocked(sendEmail).mockClear();
  vi.mocked(logMessage).mockClear();
});

describe("who hears about a new Futprep registration", () => {
  it("is Futprep's owners, admins and CEO when there are any, and not the founders", async () => {
    vi.mocked(ownerAndAdminEmails).mockResolvedValue(["desk@example.com", "ceo@example.com"]);
    vi.mocked(platformOwnerEmails).mockReturnValue(["founder@example.com"]);
    expect(await newRegistrationRecipients(1)).toEqual({ to: ["desk@example.com", "ceo@example.com"], fallback: false });
    expect(await notifyStaffOfNewRegistration(1, facts)).toBe(2);
    expect(vi.mocked(sendEmail).mock.calls.map(([arg]) => arg.to)).toEqual(["desk@example.com", "ceo@example.com"]);
    expect(vi.mocked(sendEmail).mock.calls[0][0].log).toEqual({ template: TEMPLATE_STAFF_NEW_REGISTRATION, organizationId: 1 });
  });

  it("falls back to PortPass's founders while Futprep has no one, each once", async () => {
    vi.mocked(platformOwnerEmails).mockReturnValue(["Founder@Example.com ", "founder@example.com", "not-an-address"]);
    expect(await newRegistrationRecipients(1)).toEqual({ to: ["founder@example.com"], fallback: true });
    expect(await notifyStaffOfNewRegistration(1, facts)).toBe(1);
  });

  it("falls back when the team lookup fails", async () => {
    vi.mocked(ownerAndAdminEmails).mockRejectedValue(new Error("down"));
    vi.mocked(platformOwnerEmails).mockReturnValue(["founder@example.com"]);
    expect((await newRegistrationRecipients(1)).to).toEqual(["founder@example.com"]);
  });

  it("logs one skipped line when there is no one at all, and sends nothing", async () => {
    expect(await notifyStaffOfNewRegistration(1, facts)).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(logMessage).toHaveBeenCalledWith(expect.objectContaining({ template: TEMPLATE_STAFF_NEW_REGISTRATION, status: "skipped", recipient: "(no one on file)" }));
  });

  it("never throws into the registration", async () => {
    vi.mocked(platformOwnerEmails).mockReturnValue(["founder@example.com"]);
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("Resend down"));
    await expect(notifyStaffOfNewRegistration(1, facts)).resolves.toBe(0);
  });
});
