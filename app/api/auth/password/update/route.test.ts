import { beforeEach, describe, expect, it, vi } from "vitest";

// Changing a password on an account with two-step login (Bex, 10 Dec 2026:
// Supabase refused with insufficient_aal and the screen only said "We
// couldn't save the new password"). The code step is never skipped: the
// route answers second_step and changes nothing until the session has
// entered a code.
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth/sameOrigin", () => ({ rejectCrossSite: () => null }));
vi.mock("@/lib/auth/guards", () => ({ requireSignedInApi: async () => ({ ok: true, session: { userId: "test-user", email: "test-admin@example.com" } }) }));
vi.mock("@/lib/auth/routing", () => ({ LAST_CHOICE_COOKIE: "x", resolveDestination: () => "/account" }));

const state = { aal: { currentLevel: "aal1", nextLevel: "aal2" } as { currentLevel: string; nextLevel: string }, updateError: null as null | { code: string; status: number } };
const updateUser = vi.fn(async () => ({ error: state.updateError }));
const freshAmr = () => [{ method: "recovery", timestamp: Math.floor(Date.now() / 1000) - 60 }];

vi.mock("@/lib/auth/server", () => ({
  createAuthClient: async () => ({
    auth: {
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: state.aal, error: null }) },
      getClaims: async () => ({ data: { claims: { amr: freshAmr() } } }),
      updateUser,
    },
  }),
  createDetachedAuthClient: () => ({ auth: { signInWithPassword: async () => ({ data: null, error: { code: "invalid_credentials" } }), signOut: async () => ({}) } }),
}));

import { POST } from "./route";

const request = () => new Request("https://portpassbahamas.com/api/auth/password/update", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://portpassbahamas.com" }, body: JSON.stringify({ password: "a-long-new-passphrase" }) });

beforeEach(() => {
  updateUser.mockClear();
  state.updateError = null;
});

describe("POST /api/auth/password/update with two-step login", () => {
  it("asks for the code first and changes nothing when the session hasn't entered one", async () => {
    state.aal = { currentLevel: "aal1", nextLevel: "aal2" };
    const res = await POST(request());
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "second_step" });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("changes the password once the code has been entered this session", async () => {
    state.aal = { currentLevel: "aal2", nextLevel: "aal2" };
    const res = await POST(request());
    expect(res.status).toBe(200);
    expect(updateUser).toHaveBeenCalledTimes(1);
  });

  it("still answers second_step if Supabase refuses with insufficient_aal", async () => {
    state.aal = { currentLevel: "aal1", nextLevel: "aal1" };
    state.updateError = { code: "insufficient_aal", status: 401 };
    const res = await POST(request());
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "second_step" });
  });
});
