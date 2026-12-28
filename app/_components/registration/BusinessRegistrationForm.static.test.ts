import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Continue and Submit share a spot: without their own keys React reuses the
// clicked Continue as the Submit button, and the click submits the form as
// the last step opens (found in the Tyra dry run, 28 Dec 2026).
describe("register form buttons", () => {
  it("gives Continue and Submit their own keys", () => {
    const source = readFileSync(new URL("./BusinessRegistrationForm.tsx", import.meta.url), "utf8");
    expect(source).toContain('<button key="continue"');
    expect(source).toContain('<button key="submit"');
  });
});
