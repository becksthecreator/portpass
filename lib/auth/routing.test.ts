import { describe, expect, it } from "vitest";
import { afterFirstConfirmation, resolveDestination } from "./routing";
import type { Session } from "./session";

const base: Session = { userId: "u1", email: "test@example.com", phone: null, profile: null, memberships: [], platformRole: null };

// "Which one are you?" is asked after the account exists (normal sign-in
// brief), once, and only when nothing else already says where to go.
describe("resolveDestination: first arrival", () => {
  it("sends a brand-new account with no ?as= to /welcome", () => {
    expect(resolveDestination(base, { firstArrival: true })).toBe("/welcome");
  });

  it("keeps ?as=business and ?as=customer from the sign-up link", () => {
    expect(resolveDestination(base, { firstArrival: true, intent: "business" })).toBe("/business/setup");
    expect(resolveDestination(base, { firstArrival: true, intent: "customer" })).toBe("/account");
  });

  it("lets a safe ?next= win (guest-first links)", () => {
    expect(resolveDestination(base, { firstArrival: true, next: "/futprep/register" })).toBe("/futprep/register");
  });

  it("doesn't ask an invited owner, a founder, or anyone signing in again", () => {
    const founder: Session = { ...base, platformRole: "platform_owner" };
    expect(resolveDestination(founder, { firstArrival: true })).toBe("/admin");
    expect(resolveDestination(base, { firstArrival: false })).toBe("/account");
    expect(resolveDestination(base, {})).toBe("/account");
  });
});

// Nobody chooses a password before proving they own the inbox: a password
// sign-up's first confirmation goes to "Choose a password for your account"
// and then on to where it would have landed.
describe("afterFirstConfirmation", () => {
  it("sends a just-confirmed password sign-up to choose a password, then on", () => {
    expect(afterFirstConfirmation("/welcome", { rotated: true, signupMethod: "password" })).toBe("/reset-password?new=1&next=%2Fwelcome");
    expect(afterFirstConfirmation("/futprep/register?x=1", { rotated: true, signupMethod: "password" })).toBe("/reset-password?new=1&next=%2Ffutprep%2Fregister%3Fx%3D1");
  });

  it("leaves code and Google sign-ups, and anyone confirmed before, where they were going", () => {
    expect(afterFirstConfirmation("/welcome", { rotated: true, signupMethod: undefined })).toBe("/welcome");
    expect(afterFirstConfirmation("/account", { rotated: false, signupMethod: "password" })).toBe("/account");
  });
});
