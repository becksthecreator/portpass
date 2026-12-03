import { beforeEach, describe, expect, it, vi } from "vitest";

// Email + password sign-in, with Supabase Auth replaced by a fake. What is
// checked: a short password is refused before Supabase is asked, the
// sign-in and reset answers never say whether an email has an account, the
// rate limits still apply, and a request from another site is refused.
// TEST people only, at @example.com.
type AuthError = { code: string; status: number; message?: string };
const fake = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  failedSignIns: 0,
}));

vi.mock("@/lib/auth/server", () => ({
  createAuthClient: vi.fn(async () => ({
    auth: {
      signInWithPassword: fake.signInWithPassword,
      signUp: fake.signUp,
      resetPasswordForEmail: fake.resetPasswordForEmail,
      getUser: fake.getUser,
      updateUser: fake.updateUser,
    },
  })),
}));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined })) }));
vi.mock("@/lib/auth/bootstrap", () => ({ bootstrapUser: vi.fn(async () => undefined) }));
vi.mock("@/lib/auth/session", () => ({ sessionForUser: vi.fn(async (user: { id: string; email: string | null }) => ({ userId: user.id, email: user.email })) }));
vi.mock("@/lib/auth/routing", () => ({ LAST_CHOICE_COOKIE: "pp_last", resolveDestination: vi.fn(() => "/account") }));
vi.mock("@/db/alerts", () => ({ recordFailedSignIn: vi.fn(async () => { fake.failedSignIns += 1; }) }));
vi.mock("@/db/categories", () => ({ isKnownSectionSlug: vi.fn(async () => true) }));
vi.mock("@/lib/afterResponse", () => ({ afterResponse: (fn: () => Promise<void>) => void fn() }));

import { POST as forgot } from "./forgot/route";
import { POST as login } from "./login/route";
import { POST as signup } from "./signup/route";
import { POST as update } from "./update/route";

let ip = 0;
function call(handler: (request: Request) => Promise<Response>, path: string, body: unknown, headers: Record<string, string> = {}) {
  ip += 1;
  return handler(new Request(`https://portpass.test/api/auth/password/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${ip % 250}`, "sec-fetch-site": "same-origin", ...headers },
    body: JSON.stringify(body),
  }));
}

const user = { id: "test-user", email: "test-signin@example.com", phone: null, user_metadata: {} };
const authError = (code: string, status = 400, message = ""): { data: { user: null; session: null }; error: AuthError } => ({ data: { user: null, session: null }, error: { code, status, message } });

beforeEach(() => {
  vi.clearAllMocks();
  fake.failedSignIns = 0;
});

describe("POST /api/auth/password/login", () => {
  it("signs in with the right password and says where to go", async () => {
    fake.signInWithPassword.mockResolvedValueOnce({ data: { user, session: {} }, error: null });
    const response = await call(login, "login", { email: "Test-Signin@example.com", password: "a long TEST password" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, next: "/account" });
    expect(fake.signInWithPassword).toHaveBeenCalledWith({ email: "test-signin@example.com", password: "a long TEST password" });
  });

  it("gives the same answer for a wrong password and an email with no account", async () => {
    fake.signInWithPassword.mockResolvedValueOnce(authError("invalid_credentials"));
    const wrong = await call(login, "login", { email: "test-has-account@example.com", password: "not the password" });
    fake.signInWithPassword.mockResolvedValueOnce(authError("invalid_credentials"));
    const unknown = await call(login, "login", { email: "test-no-account@example.com", password: "not the password" });
    // An account made with emailed codes has no password yet: same words.
    fake.signInWithPassword.mockResolvedValueOnce(authError("user_not_found", 404));
    const other = await call(login, "login", { email: "test-other@example.com", password: "not the password" });

    const answers = await Promise.all([wrong, unknown, other].map(async (r) => ({ status: r.status, body: await r.json() })));
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[1]).toEqual(answers[2]);
    expect(answers[0].body.error).toMatch(/don’t match/);
    expect(JSON.stringify(answers)).not.toMatch(/no account|not found|doesn.t exist/i);
    expect(fake.failedSignIns).toBe(3);
  });

  it("never logs the password", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fake.signInWithPassword.mockResolvedValueOnce(authError("invalid_credentials"));
    await call(login, "login", { email: "test-log@example.com", password: "TEST-secret-in-logs" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("TEST-secret-in-logs");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("test-log@example.com");
    warn.mockRestore();
  });

  it("stops after five tries for one email, from any address", async () => {
    fake.signInWithPassword.mockResolvedValue(authError("invalid_credentials"));
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) statuses.push((await call(login, "login", { email: "test-limit@example.com", password: "guess number " + i })).status);
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
    expect(fake.signInWithPassword).toHaveBeenCalledTimes(5);
    fake.signInWithPassword.mockReset();
  });

  it("stops after twenty tries from one address", async () => {
    fake.signInWithPassword.mockResolvedValue(authError("invalid_credentials"));
    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1) {
      statuses.push((await login(new Request("https://portpass.test/api/auth/password/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.77", "sec-fetch-site": "same-origin" },
        body: JSON.stringify({ email: `test-spray-${i}@example.com`, password: "guess guess guess" }),
      }))).status);
    }
    expect(statuses.slice(0, 20).every((s) => s === 400)).toBe(true);
    expect(statuses[20]).toBe(429);
    fake.signInWithPassword.mockReset();
  });

  it("refuses a sign-in sent from another site", async () => {
    const response = await call(login, "login", { email: "test-csrf@example.com", password: "a long TEST password" }, { "sec-fetch-site": "cross-site" });
    expect(response.status).toBe(403);
    expect(fake.signInWithPassword).not.toHaveBeenCalled();
  });

  it("refuses fields it doesn't read", async () => {
    const response = await call(login, "login", { email: "test-extra@example.com", password: "a long TEST password", role: "platform_owner" });
    expect(response.status).toBe(400);
    expect(fake.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/password/signup", () => {
  it("refuses a password under 10 characters without asking Supabase", async () => {
    const response = await call(signup, "signup", { email: "test-short@example.com", password: "short1234", intent: "customer" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/at least 10/);
    expect(fake.signUp).not.toHaveBeenCalled();
  });

  it("asks for the email to be confirmed, and answers an existing email the same way", async () => {
    fake.signUp.mockResolvedValueOnce({ data: { user: { ...user, identities: [{}] }, session: null }, error: null });
    const fresh = await call(signup, "signup", { email: "test-new@example.com", password: "a long TEST password", intent: "customer" });
    // Supabase hides an existing account (no identities, no email sent)...
    fake.signUp.mockResolvedValueOnce({ data: { user: { ...user, identities: [] }, session: null }, error: null });
    const existing = await call(signup, "signup", { email: "test-signin@example.com", password: "a long TEST password", intent: "customer" });
    // ...or, set the other way, says so: still the same answer here.
    fake.signUp.mockResolvedValueOnce(authError("user_already_exists", 422));
    const told = await call(signup, "signup", { email: "test-signin@example.com", password: "a long TEST password", intent: "customer" });
    const bodies = await Promise.all([fresh, existing, told].map(async (r) => ({ status: r.status, body: await r.json() })));
    expect(bodies[0]).toEqual({ status: 200, body: { ok: true, confirm: true, message: expect.stringMatching(/confirm/) } });
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  it("sends the confirmation link back through /api/auth/confirm with what was typed as metadata", async () => {
    fake.signUp.mockResolvedValueOnce({ data: { user, session: null }, error: null });
    await call(signup, "signup", { email: "test-biz@example.com", password: "a long TEST password", intent: "business", fullName: "TEST Owner", phone: "242-555-0101", businessName: "TEST Gym", section: "sports-fitness", next: "/business/setup" });
    const args = fake.signUp.mock.calls[0][0];
    expect(args.options.emailRedirectTo).toBe("https://portpass.test/api/auth/confirm?next=%2Fbusiness%2Fsetup");
    expect(args.options.data).toMatchObject({ full_name: "TEST Owner", intent: "business", business_name: "TEST Gym", section: "sports-fitness" });
  });

  it("explains a password Supabase refuses as leaked", async () => {
    fake.signUp.mockResolvedValueOnce(authError("weak_password", 422, "Password is known to be weak and easy to guess (pwned)"));
    const response = await call(signup, "signup", { email: "test-pwned@example.com", password: "password1234", intent: "customer" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/data breach/);
  });

  it("stops after five sign-ups for one email", async () => {
    fake.signUp.mockResolvedValue({ data: { user, session: null }, error: null });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) statuses.push((await call(signup, "signup", { email: "test-signup-limit@example.com", password: "a long TEST password", intent: "customer" })).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    fake.signUp.mockReset();
  });
});

describe("POST /api/auth/password/forgot", () => {
  it("gives the same answer for an unknown email, a known one, and a Supabase refusal", async () => {
    fake.resetPasswordForEmail.mockResolvedValueOnce({ data: {}, error: null });
    const known = await call(forgot, "forgot", { email: "test-signin@example.com" });
    fake.resetPasswordForEmail.mockResolvedValueOnce({ data: {}, error: null });
    const unknown = await call(forgot, "forgot", { email: "test-nobody@example.com" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fake.resetPasswordForEmail.mockResolvedValueOnce({ data: null, error: { code: "over_email_send_rate_limit", status: 429, message: "For security purposes, you can only request this after 42 seconds." } });
    const throttled = await call(forgot, "forgot", { email: "test-signin@example.com" });
    warn.mockRestore();
    const bodies = await Promise.all([known, unknown, throttled].map(async (r) => ({ status: r.status, body: await r.json() })));
    expect(bodies[0]).toEqual({ status: 200, body: { ok: true, message: expect.stringMatching(/If there’s a PortPass account/) } });
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  it("links back to /reset-password through /api/auth/confirm", async () => {
    fake.resetPasswordForEmail.mockResolvedValueOnce({ data: {}, error: null });
    await call(forgot, "forgot", { email: "test-link@example.com" });
    expect(fake.resetPasswordForEmail).toHaveBeenCalledWith("test-link@example.com", { redirectTo: "https://portpass.test/api/auth/confirm?next=%2Freset-password" });
  });

  it("stops sending to one email after three, still with the same answer", async () => {
    fake.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    const bodies: unknown[] = [];
    for (let i = 0; i < 4; i += 1) {
      const r = await call(forgot, "forgot", { email: "test-reset-limit@example.com" });
      bodies.push({ status: r.status, body: await r.json() });
    }
    expect(fake.resetPasswordForEmail).toHaveBeenCalledTimes(3);
    expect(bodies[3]).toEqual(bodies[0]);
    fake.resetPasswordForEmail.mockReset();
  });

  it("refuses a request from another site", async () => {
    const response = await call(forgot, "forgot", { email: "test-csrf@example.com" }, { "sec-fetch-site": "cross-site" });
    expect(response.status).toBe(403);
    expect(fake.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/password/update", () => {
  it("refuses a password under 10 characters", async () => {
    const response = await call(update, "update", { password: "123456789" });
    expect(response.status).toBe(400);
    expect(fake.updateUser).not.toHaveBeenCalled();
  });

  it("needs the session the reset link gave", async () => {
    fake.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const response = await call(update, "update", { password: "a long TEST password" });
    expect(response.status).toBe(401);
    expect(fake.updateUser).not.toHaveBeenCalled();
  });

  it("saves the new password for the signed-in person", async () => {
    fake.getUser.mockResolvedValueOnce({ data: { user }, error: null });
    fake.updateUser.mockResolvedValueOnce({ data: { user }, error: null });
    const response = await call(update, "update", { password: "a long TEST password" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, next: "/account" });
    expect(fake.updateUser).toHaveBeenCalledWith({ password: "a long TEST password" });
  });
});
