import { describe, expect, it } from "vitest";
import { cleanText, hashInviteToken, inviteLink, inviteRoleOf, newInviteToken, parseJoin, profileSlug, TOKEN_PATTERN } from "./staffInvite";

// Staff invite links: the rules Security & QA's design review set (D1, D2).
const token = "abcdefghijklmnopqrstuvwx";
const join = (extra: Record<string, unknown> = {}) => ({ token, accountKey: "test-coach", pin: "test password one", pinAgain: "test password one", displayName: "TEST — delete Coach", positionTitle: "", bio: "", ...extra });

describe("invite tokens", () => {
  it("are 144 random bits in 24 URL-safe characters, kept only as a sha256", () => {
    const a = newInviteToken();
    expect(a).toMatch(TOKEN_PATTERN);
    expect(newInviteToken()).not.toBe(a);
    expect(hashInviteToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteToken(a)).not.toContain(a);
  });

  it("travel after '#', never in the path or the query (D1)", () => {
    const link = inviteLink("https://portpassbahamas.com", token);
    expect(link).toBe(`https://portpassbahamas.com/futprep/staff/join#${token}`);
    const url = new URL(link);
    expect(url.pathname).toBe("/futprep/staff/join");
    expect(url.search).toBe("");
  });
});

describe("invite roles", () => {
  it("are coach by default or helper, never admin or CEO", () => {
    expect(inviteRoleOf(undefined)).toBe("coach");
    expect(inviteRoleOf("helper")).toBe("helper");
    expect(inviteRoleOf("admin")).toBeNull();
    expect(inviteRoleOf("ceo")).toBeNull();
  });
});

describe("parseJoin", () => {
  it("takes the fields it knows, with a default title, and never a role", () => {
    const parsed = parseJoin(join({ role: "ceo", accountKey: " Test-Coach " }));
    expect(parsed).toEqual({ ok: true, value: { token, accountKey: "test-coach", pin: "test password one", displayName: "TEST — delete Coach", positionTitle: "Coach", bio: "" } });
  });

  it("refuses a bad link, account name, PIN or name", () => {
    expect(parseJoin(join({ token: "short" }))).toEqual({ ok: false, problem: "token" });
    expect(parseJoin(join({ accountKey: "no spaces allowed" }))).toEqual({ ok: false, problem: "account_key" });
    expect(parseJoin(join({ pin: "12345", pinAgain: "12345" }))).toEqual({ ok: false, problem: "pin" });
    expect(parseJoin(join({ pin: "1111111111", pinAgain: "1111111111" }))).toEqual({ ok: false, problem: "pin" });
    expect(parseJoin(join({ accountKey: "testcoachname", pin: "testcoachname", pinAgain: "testcoachname" }))).toEqual({ ok: false, problem: "pin" });
    expect(parseJoin(join({ pinAgain: "test password two" }))).toEqual({ ok: false, problem: "pin_mismatch" });
    expect(parseJoin(join({ displayName: " \u200B " }))).toEqual({ ok: false, problem: "display_name" });
  });

  it("cleans and caps what will be shown publicly", () => {
    const parsed = parseJoin(join({ displayName: "  TEST\u0000  Coach\u202E ", positionTitle: "x".repeat(90), bio: `Line one\u0007\n\n\n\nLine two ${"y".repeat(700)}` }));
    if (!parsed.ok) throw new Error("expected ok");
    expect(parsed.value.displayName).toBe("TEST Coach");
    expect(parsed.value.positionTitle).toHaveLength(60);
    expect(parsed.value.bio.startsWith("Line one\n\nLine two")).toBe(true);
    expect(parsed.value.bio.length).toBeLessThanOrEqual(600);
  });
});

describe("cleanText and profileSlug", () => {
  it("drops control and direction characters", () => {
    expect(cleanText("a\u0001b\u200Dc\u2066d", 10)).toBe("a bcd");
    expect(cleanText(42, 10)).toBe("");
  });

  it("makes a profile address from the name with a random end", () => {
    expect(profileSlug("André O'Neil")).toMatch(/^andre-o-neil-[0-9a-f]{4}$/);
    expect(profileSlug("!!!")).toMatch(/^coach-[0-9a-f]{4}$/);
  });
});
