import { beforeEach, describe, expect, it, vi } from "vitest";

// The owner alert's who and when, with the database and email replaced:
// an owner gets one email, an unclaimed business gets none (and a log
// line), and a failure never escapes to the registration.
const state = vi.hoisted(() => ({ owners: [] as string[], ownersThrow: false, id: 42 as number | null }));

vi.mock("./business", () => ({
  listOwnerEmails: vi.fn(async () => {
    if (state.ownersThrow) throw new Error("db down");
    return state.owners;
  }),
}));
vi.mock("./growth", () => ({ logMessage: vi.fn(async () => {}) }));
vi.mock("./supabase", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.id ? { id: state.id } : null }) }) }) }) }),
  }),
}));
vi.mock("@/lib/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email")>()), sendEmail: vi.fn(async () => "sent" as const) }));

import { sendEmail } from "@/lib/email";
import { logMessage } from "./growth";
import { notifyOwnersOfRegistration, TEMPLATE_OWNER_NEW_REGISTRATION } from "./registrationOwnerAlerts";

const input = (over: Partial<Parameters<typeof notifyOwnersOfRegistration>[0]> = {}) => ({
  organizationId: 9,
  slug: "test-tutoring",
  businessName: "TEST Tutoring",
  className: "TEST Biology",
  registrationStatus: "pending",
  referenceCode: "PP-2027-AB12CD34",
  origin: "https://portpass.test",
  ...over,
});

beforeEach(() => {
  state.owners = [];
  state.ownersThrow = false;
  state.id = 42;
  vi.mocked(sendEmail).mockReset().mockResolvedValue("sent");
  vi.mocked(logMessage).mockClear();
});

describe("telling the owner about a registration", () => {
  it("sends one email to each owner, with a link to the registration", async () => {
    state.owners = ["Owner@test.portpass.local", "owner@test.portpass.local"];
    expect(await notifyOwnersOfRegistration(input())).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const sent = vi.mocked(sendEmail).mock.calls[0][0];
    expect(sent.to).toBe("owner@test.portpass.local");
    expect(sent.log).toEqual({ template: TEMPLATE_OWNER_NEW_REGISTRATION, organizationId: 9 });
    expect(sent.html).toContain('href="https://portpass.test/business/test-tutoring/registrations/42"');
  });

  it("sends nothing when the business has no owner yet, and logs why", async () => {
    expect(await notifyOwnersOfRegistration(input())).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(logMessage).toHaveBeenCalledWith(expect.objectContaining({ organizationId: 9, template: TEMPLATE_OWNER_NEW_REGISTRATION, status: "skipped" }));
  });

  it("never throws: not when the email fails, and not when the owners can't be read", async () => {
    state.owners = ["owner@test.portpass.local"];
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("Resend down"));
    await expect(notifyOwnersOfRegistration(input())).resolves.toBe(0);
    vi.mocked(sendEmail).mockResolvedValueOnce("failed");
    await expect(notifyOwnersOfRegistration(input())).resolves.toBe(0);
    state.ownersThrow = true;
    await expect(notifyOwnersOfRegistration(input())).resolves.toBe(0);
  });

  it("links to the registrations list if the row can't be found", async () => {
    state.owners = ["owner@test.portpass.local"];
    state.id = null;
    await notifyOwnersOfRegistration(input());
    expect(vi.mocked(sendEmail).mock.calls[0][0].html).toContain('href="https://portpass.test/business/test-tutoring/registrations"');
  });

  it("words a waitlist entry as the waitlist", async () => {
    state.owners = ["owner@test.portpass.local"];
    await notifyOwnersOfRegistration(input({ registrationStatus: "waitlist" }));
    expect(vi.mocked(sendEmail).mock.calls[0][0].subject).toContain("new waitlist place");
  });
});
