import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answersAsSent, AUTH_NOTICES, authErrorFor, authNotice, hasFreshInboxProof, isVerifiedUser, maskEmail, PASSWORD_HINT, passwordProblem, SECOND_STEP_NEEDED, secondStepHref, secondStepPending } from "./password";

// A password change needs fresh proof of the inbox (security review of #311).
describe("hasFreshInboxProof", () => {
  const now = 1_800_000_000;
  it("accepts a reset link, a code or a confirmation link from the last 15 minutes", () => {
    expect(hasFreshInboxProof([{ method: "recovery", timestamp: now - 60 }], now)).toBe(true);
    expect(hasFreshInboxProof([{ method: "otp", timestamp: now - 899 }], now)).toBe(true);
    expect(hasFreshInboxProof([{ method: "password", timestamp: now - 9000 }, { method: "email/signup", timestamp: now - 10 }], now)).toBe(true);
  });

  it("refuses an old proof, a password or Google sign-in, and the timeless string form", () => {
    expect(hasFreshInboxProof([{ method: "recovery", timestamp: now - 901 }], now)).toBe(false);
    expect(hasFreshInboxProof([{ method: "password", timestamp: now }], now)).toBe(false);
    expect(hasFreshInboxProof([{ method: "oauth", timestamp: now }], now)).toBe(false);
    expect(hasFreshInboxProof(["otp"], now)).toBe(false);
    expect(hasFreshInboxProof(undefined, now)).toBe(false);
    expect(hasFreshInboxProof([{ method: "otp", timestamp: now + 3600 }], now)).toBe(false);
  });
});

// Sign-up, forgot and resend never tell a stranger whether an address has
// an account, Supabase's own send limit included.
describe("answersAsSent", () => {
  it("answers 'check your email' for an existing or unknown address and for Supabase's send limit", () => {
    expect(answersAsSent(null, "forgot")).toBe(true);
    expect(answersAsSent({ code: "over_email_send_rate_limit", status: 429 }, "forgot")).toBe(true);
    expect(answersAsSent({ status: 429 }, "resend")).toBe(true);
    expect(answersAsSent({ code: "user_already_exists", status: 422 }, "signup")).toBe(true);
    expect(answersAsSent({ code: "email_exists" }, "signup")).toBe(true);
    expect(answersAsSent({ code: "user_not_found" }, "resend")).toBe(true);
  });

  it("still reports a real outage", () => {
    expect(answersAsSent({ code: "unexpected_failure", status: 500 }, "forgot")).toBe(false);
    expect(answersAsSent({ code: "signup_disabled" }, "signup")).toBe(false);
  });
});

describe("maskEmail", () => {
  it("shows the first letter and the domain only", () => {
    expect(maskEmail("test.person@example.com")).toBe("t…@example.com");
    expect(maskEmail(null)).toBe("your account");
    expect(maskEmail("@example.com")).toBe("your account");
  });
});
import { passwordSignUpReady } from "./settings";

describe("passwordProblem", () => {
  it("accepts a normal password", () => {
    expect(passwordProblem("harbour-signal-42", "test@example.com")).toBeNull();
  });

  it("needs at least 10 characters", () => {
    expect(passwordProblem("short1234", "test@example.com")).toBe("Use at least 10 characters.");
    expect(passwordProblem("exactly10!", "test@example.com")).toBeNull();
  });

  it("refuses one character repeated", () => {
    expect(passwordProblem("aaaaaaaaaaaa", "test@example.com")).toBe("Use more than one kind of character.");
  });

  it("refuses the email address, or its name part, in any case", () => {
    expect(passwordProblem("Longname.Person@Example.com", "longname.person@example.com")).toMatch(/email address/);
    expect(passwordProblem("longname.person", "longname.person@example.com")).toMatch(/email address/);
  });

  it("refuses more than Supabase can store", () => {
    expect(passwordProblem("ab".repeat(40), "test@example.com")).toBe("Use 72 characters or fewer.");
  });

  it("has a short hint that states the rules", () => {
    expect(PASSWORD_HINT).toBe("At least 10 characters, and not your email address.");
  });
});

describe("authErrorFor", () => {
  it("reads a wrong password and an unknown address the same way", () => {
    const f = authErrorFor({ code: "invalid_credentials", status: 400 }, "signin");
    expect(f).toEqual({ error: "That email and password don’t match. Try again, or reset your password.", code: "wrong_password", status: 400 });
    expect(authErrorFor({ message: "Invalid login credentials" }, "signin").code).toBe("wrong_password");
  });

  it("tells an unconfirmed account to confirm, so the form can offer the link again", () => {
    expect(authErrorFor({ code: "email_not_confirmed" }, "signin")).toMatchObject({ code: "unconfirmed", status: 403 });
  });

  it("turns Supabase's weak_password (including the leaked-password check) into plain words", () => {
    const f = authErrorFor({ code: "weak_password", status: 422 }, "signup");
    expect(f.code).toBe("weak_password");
    expect(f.error).toMatch(/stronger password/);
    expect(f.error).toMatch(/data leak/);
  });

  it("maps rate limits, a repeated password and sign-ups being off", () => {
    expect(authErrorFor({ code: "over_email_send_rate_limit", status: 429 }, "resend")).toMatchObject({ code: "rate_limited", status: 429 });
    expect(authErrorFor({ status: 429 }, "signin").code).toBe("rate_limited");
    expect(authErrorFor({ code: "same_password" }, "update").code).toBe("same_password");
    expect(authErrorFor({ code: "signup_disabled" }, "signup").code).toBe("not_available");
  });

  it("reads insufficient_aal as the second step still to do", () => {
    expect(authErrorFor({ code: "insufficient_aal", status: 401 }, "update")).toEqual({ error: SECOND_STEP_NEEDED, code: "second_step", status: 403 });
  });

  it("never passes the provider's own message through", () => {
    const f = authErrorFor({ code: "unexpected_failure", message: "user someone@example.com broke" }, "signup");
    expect(f).toEqual({ error: "We couldn’t create the account. Please try again.", code: "failed", status: 400 });
  });
});

describe("isVerifiedUser", () => {
  it("needs email_confirmed_at for an email account", () => {
    expect(isVerifiedUser({ email: "a@example.com", email_confirmed_at: "2026-11-29T10:00:00Z" })).toBe(true);
    expect(isVerifiedUser({ email: "a@example.com", email_confirmed_at: null })).toBe(false);
    expect(isVerifiedUser({ email: "a@example.com" })).toBe(false);
    expect(isVerifiedUser({ email: "a@example.com", confirmed_at: "2026-11-29T10:00:00Z" })).toBe(false);
  });

  it("uses the phone stamp for a phone-only account, and refuses nothing at all", () => {
    expect(isVerifiedUser({ phone: "12425550101", phone_confirmed_at: "2026-11-29T10:00:00Z" })).toBe(true);
    expect(isVerifiedUser({ phone: "12425550101" })).toBe(false);
    expect(isVerifiedUser(null)).toBe(false);
  });
});

describe("authNotice", () => {
  it("knows the link errors and ignores anything else", () => {
    expect(authNotice("reset_expired")).toBe(AUTH_NOTICES.reset_expired);
    expect(authNotice("link_expired")).toMatch(/expired/);
    expect(authNotice("toString")).toBeNull();
    expect(authNotice(undefined)).toBeNull();
  });
});

// Password sign-up is only offered while Supabase makes new accounts
// confirm their email; with "Confirm email" off it would sign them in
// before the address was proven.
describe("passwordSignUpReady", () => {
  const saved = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY };
  beforeEach(() => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  });
  afterEach(() => {
    if (saved.url === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = saved.url;
    if (saved.key === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = saved.key;
  });

  const answering = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it("is on when Supabase asks new accounts to confirm their email", async () => {
    expect(await passwordSignUpReady(answering({ mailer_autoconfirm: false, disable_signup: false, external: { email: true } }))).toBe(true);
  });

  it("is off while Confirm email is off, sign-ups are off, or Supabase can't be asked", async () => {
    expect(await passwordSignUpReady(answering({ mailer_autoconfirm: true, external: { email: true } }))).toBe(false);
    expect(await passwordSignUpReady(answering({ mailer_autoconfirm: false, disable_signup: true }))).toBe(false);
    expect(await passwordSignUpReady(answering({}, 500))).toBe(false);
    expect(await passwordSignUpReady(vi.fn(async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBe(false);
  });
});

describe("secondStepPending", () => {
  it("is pending only for an account with an authenticator whose session hasn't entered a code", () => {
    expect(secondStepPending({ currentLevel: "aal1", nextLevel: "aal2" })).toBe(true);
    expect(secondStepPending({ currentLevel: "aal2", nextLevel: "aal2" })).toBe(false);
    expect(secondStepPending({ currentLevel: "aal1", nextLevel: "aal1" })).toBe(false);
    expect(secondStepPending(null)).toBe(false);
  });

  it("sends them to enter the code and back to the same screen", () => {
    expect(secondStepHref("/reset-password?new=1&next=%2Faccount")).toBe("/admin/verify?next=%2Freset-password%3Fnew%3D1%26next%3D%252Faccount");
  });
});
