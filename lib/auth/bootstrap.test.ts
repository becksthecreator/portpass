import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const accounts = vi.hoisted(() => ({
  getProfile: vi.fn(),
  upsertProfile: vi.fn(),
  recordLegalAcceptance: vi.fn(),
  listMemberships: vi.fn(),
  listPendingInvitesForEmail: vi.fn(),
  upsertMembership: vi.fn(),
  markInviteAccepted: vi.fn(),
  markOrganizationClaimed: vi.fn(),
  findPersonByUser: vi.fn(),
  findPersonByEmail: vi.fn(),
  linkPersonToUser: vi.fn(),
  createPerson: vi.fn(),
  linkRegistrationsToPerson: vi.fn(),
}));
vi.mock("@/db/accounts", () => ({ ...accounts, ORG_ROLES: ["org_viewer", "org_staff", "org_admin", "org_owner"] }));
const logAudit = vi.hoisted(() => vi.fn());
vi.mock("@/db/audit", () => ({ logAudit }));
vi.mock("@/db/memberPerks", () => ({ setSignupSource: vi.fn(async () => undefined) }));

import { bootstrapUser } from "./bootstrap";

// The founder role (platform_owner) comes from PLATFORM_OWNER_EMAILS, so
// it must only ever go to someone who proved the address is theirs. An
// email + password account exists before its owner taps the confirmation
// link (normal sign-in brief): until then it gets nothing by its address.
describe("bootstrapUser: only a verified email counts", () => {
  const saved = process.env.PLATFORM_OWNER_EMAILS;
  const FOUNDER = "founder@example.com";

  beforeEach(() => {
    process.env.PLATFORM_OWNER_EMAILS = FOUNDER;
    for (const fn of Object.values(accounts)) fn.mockReset();
    logAudit.mockReset();
    accounts.getProfile.mockResolvedValue(null);
    accounts.recordLegalAcceptance.mockResolvedValue(undefined);
    accounts.listMemberships.mockResolvedValue([]);
    accounts.listPendingInvitesForEmail.mockResolvedValue([{ id: 7, organizationId: 3, role: "org_owner", canViewMedical: true, invitedBy: null }]);
    accounts.findPersonByUser.mockResolvedValue(null);
    accounts.findPersonByEmail.mockResolvedValue({ id: 9, authUserId: null });
    accounts.linkRegistrationsToPerson.mockResolvedValue(0);
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.PLATFORM_OWNER_EMAILS;
    else process.env.PLATFORM_OWNER_EMAILS = saved;
  });

  it("gives platform_owner to a founder email once it is confirmed", async () => {
    const result = await bootstrapUser({ id: "u1", email: FOUNDER, email_confirmed_at: "2026-11-29T10:00:00Z" });
    expect(accounts.upsertProfile).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", platformRole: "platform_owner" }));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "profile.platform_owner_granted" }));
    expect(result).toEqual({ created: true });
  });

  it("never gives platform_owner to an unconfirmed password account with a founder email", async () => {
    await bootstrapUser({ id: "u2", email: FOUNDER, email_confirmed_at: null });
    expect(accounts.upsertProfile).toHaveBeenCalledWith(expect.objectContaining({ userId: "u2", platformRole: null }));
    expect(logAudit).not.toHaveBeenCalledWith(expect.objectContaining({ action: "profile.platform_owner_granted" }));
  });

  it("does not trust confirmed_at alone when the account has an unconfirmed email", async () => {
    await bootstrapUser({ id: "u3", email: FOUNDER, email_confirmed_at: null, confirmed_at: "2026-11-29T10:00:00Z" });
    expect(accounts.upsertProfile).toHaveBeenCalledWith(expect.objectContaining({ platformRole: null }));
  });

  it("an unconfirmed account accepts no invites and claims no earlier bookings by its address", async () => {
    await bootstrapUser({ id: "u4", email: "owner@example.com" });
    expect(accounts.listPendingInvitesForEmail).not.toHaveBeenCalled();
    expect(accounts.upsertMembership).not.toHaveBeenCalled();
    expect(accounts.linkPersonToUser).not.toHaveBeenCalled();
    expect(accounts.linkRegistrationsToPerson).not.toHaveBeenCalled();
  });

  it("a confirmed account does accept its invites and link its earlier bookings", async () => {
    await bootstrapUser({ id: "u5", email: "owner@example.com", email_confirmed_at: "2026-11-29T10:00:00Z" });
    expect(accounts.upsertMembership).toHaveBeenCalledWith(expect.objectContaining({ userId: "u5", organizationId: 3, role: "org_owner" }));
    expect(accounts.linkPersonToUser).toHaveBeenCalledWith(9, "u5");
    expect(accounts.linkRegistrationsToPerson).toHaveBeenCalledWith(9, "owner@example.com");
  });

  it("keeps a role already held and says the profile was not new", async () => {
    accounts.getProfile.mockResolvedValue({ userId: "u6", fullName: "TEST Founder", phoneE164: null, platformRole: "platform_owner", lastSeenAt: null, createdAt: "2026-01-01" });
    const result = await bootstrapUser({ id: "u6", email: FOUNDER, email_confirmed_at: "2026-11-29T10:00:00Z" });
    expect(accounts.upsertProfile).toHaveBeenCalledWith(expect.objectContaining({ platformRole: "platform_owner" }));
    expect(result).toEqual({ created: false });
  });
});
