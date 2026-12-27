import { beforeEach, describe, expect, it, vi } from "vitest";

// The PortPass owner in Futprep's staff area (Security & QA's conditions):
// "ceo" only as platform_owner, at aal2, with the 12-hour admin window open,
// and only when no Futprep PIN session is open; never the medical view.
// The cookies, the PortPass session, the step-up and the database are fakes.
vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  staffCookie: undefined as string | undefined,
  session: null as null | { userId: string; email: string | null; platformRole: string | null; profile: { fullName: string | null } | null },
  step: { aal2: false, windowOpen: false },
  audits: [] as Array<{ action: string; actorUserId?: string | null }>,
  ownerEnteredCount: 0,
  apiCall: null as null | { method: string; path: string },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      if (name === "portpass_futprep_staff" && state.staffCookie) return { value: state.staffCookie };
      if (name === "pp_admin_since") return { value: "window" };
      return undefined;
    },
  }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("REDIRECT"); }) }));

vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn(async () => state.session) }));
vi.mock("@/lib/auth/admin", () => ({
  ADMIN_WINDOW_COOKIE: "pp_admin_since",
  adminStepUp: vi.fn(async () => ({ ...state.step, enrolled: true, factorId: "f" })),
  adminWindowStartedAt: vi.fn(() => Date.now() - 60_000),
  currentApiCall: vi.fn(async () => state.apiCall),
}));
vi.mock("@/lib/staffSession", () => ({
  readStaffToken: (token: string | undefined) => (token ? { accountKey: token, role: "ceo" } : null),
  staffTokenValid: () => true,
  issueStaffToken: () => "token",
}));
vi.mock("@/lib/pinHash", () => ({ burnPinCheck: vi.fn(), hashPin: vi.fn(), verifyPin: vi.fn() }));
vi.mock("@/db/audit", () => ({
  logAudit: vi.fn(async (entry: { action: string; actorUserId?: string | null }) => {
    state.audits.push({ action: entry.action, actorUserId: entry.actorUserId });
  }),
}));

// A chainable stand-in for the Supabase query builder: staff_members holds
// one Futprep CEO login (TEST Alex); audit_log answers the "already noted
// in this window?" count.
vi.mock("@/db/supabase", () => {
  const query = (table: string) => {
    const result = () =>
      table === "audit_log"
        ? { count: state.ownerEnteredCount, error: null }
        : { data: [{ id: 1, name: "TEST Alex", role: "ceo", account_key: "test-ceo", pin_hash: "h", active: true, can_view_medical: false }], error: null };
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "not", "gte", "is", "order"]) chain[method] = () => chain;
    chain.maybeSingle = async () => ({ data: { can_view_medical: false, active: true }, error: null });
    chain.then = (resolve: (value: unknown) => unknown) => resolve(result());
    return chain;
  };
  return { getSupabaseAdmin: () => ({ from: query }), throwIfSupabaseError: () => undefined };
});

import {
  currentFutprepActor,
  currentFutprepStaffAccount,
  currentFutprepStaffCanViewMedical,
  currentFutprepStaffName,
  currentFutprepStaffRole,
  requireFutprepStaff,
} from "./staff-auth";

const OWNER = { userId: "00000000-0000-0000-0000-000000000001", email: "test-owner@example.com", platformRole: "platform_owner", profile: { fullName: "TEST Founder" } };

beforeEach(() => {
  state.staffCookie = undefined;
  state.session = null;
  state.step = { aal2: false, windowOpen: false };
  state.audits = [];
  state.ownerEnteredCount = 0;
  state.apiCall = null;
});

describe("who the staff area thinks is signed in", () => {
  it("a Futprep PIN session wins over a PortPass owner sign-in", async () => {
    state.staffCookie = "test-ceo";
    state.session = OWNER;
    state.step = { aal2: true, windowOpen: true };
    expect(await currentFutprepStaffRole()).toBe("ceo");
    expect(await currentFutprepStaffName()).toBe("TEST Alex");
    expect(await currentFutprepActor()).toEqual({ name: "TEST Alex", key: "test-ceo", userId: null });
    expect(state.audits).toEqual([]);
  });

  it("a platform admin who is not the owner gets nothing", async () => {
    state.session = { ...OWNER, platformRole: "platform_admin" };
    state.step = { aal2: true, windowOpen: true };
    expect(await currentFutprepStaffRole()).toBeNull();
    expect(await currentFutprepActor()).toBeNull();
  });

  it("the owner without the authenticator step gets nothing", async () => {
    state.session = OWNER;
    state.step = { aal2: false, windowOpen: true };
    expect(await currentFutprepStaffRole()).toBeNull();
  });

  it("the owner with the admin window closed gets nothing", async () => {
    state.session = OWNER;
    state.step = { aal2: true, windowOpen: false };
    expect(await currentFutprepStaffRole()).toBeNull();
    await expect(requireFutprepStaff(["admin", "ceo"], "/futprep/staff/admin")).rejects.toThrow("REDIRECT");
  });

  it("nobody signed in gets nothing", async () => {
    expect(await currentFutprepStaffRole()).toBeNull();
  });

  it("the owner with aal2 and the window open is the CEO, named as the PortPass owner", async () => {
    state.session = OWNER;
    state.step = { aal2: true, windowOpen: true };
    expect(await currentFutprepStaffRole()).toBe("ceo");
    expect(await requireFutprepStaff(["admin", "ceo"], "/futprep/staff/admin")).toBe("ceo");
    expect(await currentFutprepStaffName()).toBe("PortPass owner (TEST Founder)");
    expect(await currentFutprepActor()).toEqual({ name: "PortPass owner (TEST Founder)", key: `owner:${OWNER.userId}`, userId: OWNER.userId });
    // Never a login: the PIN-only routes (change PIN) still refuse them.
    expect(await currentFutprepStaffAccount()).toBeNull();
  });
});

describe("the owner never gets the medical view here", () => {
  it("currentFutprepStaffCanViewMedical is false for the owner acting as CEO", async () => {
    state.session = OWNER;
    state.step = { aal2: true, windowOpen: true };
    expect(await currentFutprepStaffRole()).toBe("ceo");
    expect(await currentFutprepStaffCanViewMedical()).toBe(false);
  });

  it("while Futprep's own CEO login keeps it", async () => {
    state.staffCookie = "test-ceo";
    expect(await currentFutprepStaffCanViewMedical()).toBe(true);
  });
});

describe("the owner's trail", () => {
  it("notes the owner's first visit in a window once, with their user id", async () => {
    state.session = OWNER;
    state.step = { aal2: true, windowOpen: true };
    await currentFutprepStaffRole();
    expect(state.audits).toEqual([{ action: "futprep.owner_entered", actorUserId: OWNER.userId }]);
    state.ownerEnteredCount = 1;
    await currentFutprepStaffRole();
    expect(state.audits).toHaveLength(1);
  });

  it("writes a line with the owner's user id for each change they make", async () => {
    state.session = OWNER;
    state.step = { aal2: true, windowOpen: true };
    state.ownerEnteredCount = 1;
    state.apiCall = { method: "POST", path: "/api/futprep/staff/payments" };
    await currentFutprepStaffRole();
    expect(state.audits).toEqual([{ action: "futprep.owner_api", actorUserId: OWNER.userId }]);
  });
});
