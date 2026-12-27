import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The Owners page is read-only and for the CEO and admin logins only.
// Comments are dropped, so only code is checked.
const source = readFileSync(join(__dirname, "page.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");

describe("/futprep/staff/owners", () => {
  it("lets in the ceo and admin roles only", () => {
    expect(source).toMatch(/requireFutprepStaff\(\["ceo", "admin"\], "\/futprep\/staff\/owners"\)/);
  });

  it("has nothing that changes data: no form, button, client code or fetch", () => {
    expect(source).not.toMatch(/<form|<button|"use client"|fetch\(|onClick|action=/);
  });

  it("shows no contact, health or emergency field", () => {
    expect(source).not.toMatch(/parent_(name|phone|email)|allerg|medical|medication|emergency/);
  });
});
