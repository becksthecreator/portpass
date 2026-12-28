import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Continue and Submit share a spot: without their own keys React reuses the
// clicked Continue as the Submit button, and the click submits the form as
// the consent step opens (the same bug the Tyra dry run found in the shared
// form, 28 Dec 2026).
describe("Futprep classic register form buttons", () => {
  it("gives Continue and Submit their own keys", () => {
    const source = readFileSync(new URL("./RegistrationForm.tsx", import.meta.url), "utf8");
    expect(source).toContain('<button key="continue"');
    expect(source).toContain('<button key="submit"');
  });
});
