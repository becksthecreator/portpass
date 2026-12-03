import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH, passwordFailure, passwordProblem } from "./password";

describe("passwordProblem", () => {
  it("refuses a password shorter than 10 characters", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(10);
    expect(passwordProblem("")).toMatch(/at least 10/);
    expect(passwordProblem("123456789")).toMatch(/at least 10/);
  });

  it("accepts 10 characters, spaces included", () => {
    expect(passwordProblem("1234567890")).toBeNull();
    expect(passwordProblem("harbour signal")).toBeNull();
  });

  it("refuses more than bcrypt's 72 bytes rather than cutting it short", () => {
    expect(passwordProblem("a".repeat(72))).toBeNull();
    expect(passwordProblem("a".repeat(73))).toMatch(/72/);
    // Multi-byte characters count by bytes.
    expect(passwordProblem("é".repeat(37))).toMatch(/72/);
  });
});

describe("passwordFailure", () => {
  it("turns Supabase's refusals into plain words", () => {
    expect(passwordFailure({ code: "weak_password", message: "Password is known to be weak and easy to guess, please choose a different one. (pwned)" })).toMatch(/data breach/);
    expect(passwordFailure({ code: "weak_password", message: "Password should be at least 10 characters." })).toMatch(/too easy to guess/);
    expect(passwordFailure({ code: "same_password" })).toMatch(/current password/);
    expect(passwordFailure({ code: "unexpected_failure" })).toBeNull();
  });
});
