import { beforeEach, describe, expect, it, vi } from "vitest";

// Making, revoking and deciding staff invites: Futprep's CEO and admin
// logins only; the PortPass owner never makes one or approves one; the role
// is coach or helper; the link carries the token after "#".
vi.mock("server-only", () => ({}));
vi.mock("@/lib/revalidate", () => ({ bumpListings: vi.fn() }));
vi.mock("@/db/audit", () => ({ logAudit: vi.fn(async () => undefined) }));
const who = { role: "admin" as string | null, owner: false };
vi.mock("@/app/futprep/staff-auth", () => ({
  currentFutprepStaffRole: async () => who.role,
  canManageFutprepTeam: (role: string) => role === "admin" || role === "ceo",
  isFutprepOwnerSession: async () => who.owner,
  currentFutprepStaffId: async () => 3,
  currentFutprepStaffName: async () => "TEST Desk",
}));
const createStaffInvite = vi.fn(async () => ({ id: 1, token: "abcdefghijklmnopqrstuvwx" }));
const decideStaffInvite = vi.fn(async () => true);
vi.mock("@/db/staffInvites", () => ({
  createStaffInvite: (...a: unknown[]) => createStaffInvite(...(a as [])),
  decideStaffInvite: (...a: unknown[]) => decideStaffInvite(...(a as [])),
  revokeStaffInvite: vi.fn(async () => true),
  listOpenStaffInvites: vi.fn(async () => []),
  listPendingStaffInvites: vi.fn(async () => []),
}));

import { POST } from "./route";

const post = (body: Record<string, unknown>) => POST(new Request("https://portpassbahamas.com/api/futprep/staff/invites", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://portpassbahamas.com" }, body: JSON.stringify(body) }));

beforeEach(() => {
  who.role = "admin";
  who.owner = false;
  createStaffInvite.mockClear();
  decideStaffInvite.mockClear();
});

describe("POST /api/futprep/staff/invites", () => {
  it("is for the CEO and admin logins only", async () => {
    who.role = "coach";
    expect((await post({ action: "create", name: "TEST Coach" })).status).toBe(401);
    who.role = null;
    expect((await post({ action: "create", name: "TEST Coach" })).status).toBe(401);
    expect(createStaffInvite).not.toHaveBeenCalled();
  });

  it("refuses the PortPass owner making or approving one", async () => {
    who.owner = true;
    expect((await post({ action: "create", name: "TEST Coach" })).status).toBe(403);
    expect((await post({ action: "approve", id: 1 })).status).toBe(403);
    expect(createStaffInvite).not.toHaveBeenCalled();
    expect(decideStaffInvite).not.toHaveBeenCalled();
  });

  it("makes a coach or helper invite only, and shows the token after '#'", async () => {
    expect((await post({ action: "create", name: "TEST Coach", role: "admin" })).status).toBe(400);
    expect((await post({ action: "create", name: "TEST Coach", role: "ceo" })).status).toBe(400);
    const res = await post({ action: "create", name: "TEST Coach" });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.link).toBe("https://portpassbahamas.com/futprep/staff/join#abcdefghijklmnopqrstuvwx");
    expect(createStaffInvite).toHaveBeenCalledWith({ name: "TEST Coach", role: "coach", createdByStaffId: 3 });
  });

  it("approves and rejects through the one decision step", async () => {
    expect((await post({ action: "approve", id: 4 })).status).toBe(200);
    expect((await post({ action: "reject", id: 5 })).status).toBe(200);
    expect(decideStaffInvite.mock.calls).toEqual([[4, true, "TEST Desk"], [5, false, "TEST Desk"]]);
  });
});
