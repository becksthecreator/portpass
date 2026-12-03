import { beforeEach, describe, expect, it, vi } from "vitest";

// Where the links in sign-in emails land, with Supabase Auth replaced by a
// fake. A recovery link opens /reset-password; a bad link goes back to
// /login with a plain message; a sign-in email that worked is noted for
// Admin -> Phase 1.
const fake = vi.hoisted(() => ({ verifyOtp: vi.fn(), exchangeCodeForSession: vi.fn(), noted: 0 }));

vi.mock("@/lib/auth/server", () => ({ createAuthClient: vi.fn(async () => ({ auth: { verifyOtp: fake.verifyOtp, exchangeCodeForSession: fake.exchangeCodeForSession } })) }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined })) }));
vi.mock("@/lib/auth/bootstrap", () => ({ bootstrapUser: vi.fn(async () => undefined) }));
vi.mock("@/lib/auth/session", () => ({ sessionForUser: vi.fn(async (u: { id: string }) => ({ userId: u.id })) }));
vi.mock("@/lib/auth/routing", () => ({ LAST_CHOICE_COOKIE: "pp_last", resolveDestination: vi.fn((_s: unknown, o: { next?: string | null }) => o.next ?? "/account") }));
vi.mock("@/db/adminHealth", () => ({ saveSignInCodeUsed: vi.fn(async () => { fake.noted += 1; }) }));
vi.mock("@/lib/afterResponse", () => ({ afterResponse: (fn: () => Promise<void>) => void fn() }));

import { GET } from "./route";

const user = { id: "test-user", email: "test-link@example.com", phone: null, user_metadata: {} };
const open = (query: string) => GET(new Request(`https://portpass.test/api/auth/confirm?${query}`, { headers: { "x-forwarded-for": "192.0.2.10" } }));

beforeEach(() => {
  vi.clearAllMocks();
  fake.noted = 0;
});

describe("GET /api/auth/confirm", () => {
  it("a recovery link signs in and opens /reset-password", async () => {
    fake.verifyOtp.mockResolvedValueOnce({ data: { user, session: {} }, error: null });
    const response = await open("token_hash=TESTHASH&type=recovery");
    expect(response.headers.get("location")).toBe("https://portpass.test/reset-password");
    expect(fake.verifyOtp).toHaveBeenCalledWith({ token_hash: "TESTHASH", type: "recovery" });
    expect(fake.noted).toBe(1);
  });

  it("a code link from the default template is exchanged, and ?next=/reset-password is kept", async () => {
    fake.exchangeCodeForSession.mockResolvedValueOnce({ data: { user, session: {} }, error: null });
    const response = await open("code=TESTCODE&next=%2Freset-password");
    expect(response.headers.get("location")).toBe("https://portpass.test/reset-password");
  });

  it("a sign-up confirmation goes where the person was headed", async () => {
    fake.verifyOtp.mockResolvedValueOnce({ data: { user, session: {} }, error: null });
    const response = await open("token_hash=TESTHASH&type=email&next=%2Fbusiness%2Fsetup");
    expect(response.headers.get("location")).toBe("https://portpass.test/business/setup");
  });

  it("an expired recovery link goes back to Forgot password with a plain message", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fake.verifyOtp.mockResolvedValueOnce({ data: { user: null, session: null }, error: { code: "otp_expired", status: 403 } });
    const response = await open("token_hash=OLD&type=recovery");
    expect(response.headers.get("location")).toBe("https://portpass.test/login?error=link_failed&forgot=1");
    expect(fake.noted).toBe(0);
  });

  it("refuses a link type it doesn't handle, and an off-site next", async () => {
    expect((await open("token_hash=X&type=email_change")).headers.get("location")).toBe("https://portpass.test/login?error=link_failed");
    fake.verifyOtp.mockResolvedValueOnce({ data: { user, session: {} }, error: null });
    expect((await open("token_hash=X&type=email&next=https%3A%2F%2Fevil.example.com")).headers.get("location")).toBe("https://portpass.test/account");
  });
});
