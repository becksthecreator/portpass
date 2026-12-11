import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => "sent"), escapeHtml: (value: string) => value }));
vi.mock("./supabase", () => ({ getSupabaseAdmin: vi.fn(), throwIfSupabaseError: vi.fn() }));

import { staffRecipients } from "./privateSessionNotices";

// Bex, 11 Dec 2026: Futprep has no staff logins yet, so a new private
// session request must still reach someone who can answer it.
describe("who hears about a new private session request", () => {
  it("is the business's owners, admins and CEO when there are any", () => {
    expect(staffRecipients(["desk@example.com"], new Set(), ["founder@example.com"])).toEqual(["desk@example.com"]);
  });

  it("is PortPass's founders while the business has no one and no coach was told", () => {
    expect(staffRecipients([], new Set(), ["founder@example.com"])).toEqual(["founder@example.com"]);
  });

  it("is no one more when the coach was already told", () => {
    expect(staffRecipients([], new Set(["coach@example.com"]), ["founder@example.com"])).toEqual([]);
  });

  it("never emails the same address twice", () => {
    expect(staffRecipients(["coach@example.com", "desk@example.com", "desk@example.com"], new Set(["coach@example.com"]), [])).toEqual(["desk@example.com"]);
  });
});
