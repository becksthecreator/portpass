import { beforeEach, describe, expect, it, vi } from "vitest";

// The join route (Security & QA's review): the token only in a POST body,
// the same answer for every bad link, and nothing else learned (an account
// name being taken included) without a working link.
vi.mock("server-only", () => ({}));
vi.mock("@/db/audit", () => ({ logAudit: vi.fn(async () => undefined) }));
const db = { open: true, used: { ok: true, staffId: 9 } as { ok: true; staffId: number } | { ok: false; code: string } };
const useStaffInvite = vi.fn(async (_input: Record<string, unknown>) => db.used);
vi.mock("@/db/staffInvites", () => ({ staffInviteIsOpen: vi.fn(async () => db.open), useStaffInvite: (input: Record<string, unknown>) => useStaffInvite(input) }));

import { POST } from "./route";

let ip = 0;
const token = "abcdefghijklmnopqrstuvwx";
function post(body: Record<string, unknown>, origin = "https://portpassbahamas.com") {
  ip += 1;
  return POST(new Request("https://portpassbahamas.com/api/futprep/staff/join", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, "Sec-Fetch-Site": origin.includes("portpassbahamas") ? "same-origin" : "cross-site", "x-forwarded-for": `203.0.113.${ip}` },
    body: JSON.stringify(body),
  }));
}
const join = (extra: Record<string, unknown> = {}) => ({ action: "join", token: `${token.slice(0, 20)}${String(ip).padStart(4, "0")}`, accountKey: "test-coach", pin: "test password one", pinAgain: "test password one", displayName: "TEST — delete Coach", positionTitle: "Coach", bio: "", ...extra });

beforeEach(() => {
  db.open = true;
  db.used = { ok: true, staffId: 9 };
  useStaffInvite.mockClear();
});

describe("POST /api/futprep/staff/join", () => {
  it("refuses another site", async () => {
    const res = await post({ action: "check", token }, "https://evil.example.com");
    expect(res.status).toBe(403);
  });

  it("answers every bad link the same way", async () => {
    const bad = await post({ action: "check", token: "short" });
    db.open = false;
    const closed = await post({ action: "check", token });
    expect(bad.status).toBe(404);
    expect(closed.status).toBe(404);
    expect(await bad.json()).toEqual(await closed.json());
  });

  it("says a link works only when it does", async () => {
    expect((await post({ action: "check", token })).status).toBe(200);
  });

  it("checks the link before anything else, so a taken account name stays unknown", async () => {
    db.open = false;
    db.used = { ok: false, code: "ACCOUNT_KEY_TAKEN" };
    const res = await post(join({ pin: "1" }));
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("invite_invalid");
    expect(useStaffInvite).not.toHaveBeenCalled();
  });

  it("refuses a role in the body, joins with the fields it knows, and says a taken account name only for a working link", async () => {
    expect((await post(join({ role: "ceo" }))).status).toBe(400);
    expect(useStaffInvite).not.toHaveBeenCalled();
    const ok = await post(join());
    expect(ok.status).toBe(201);
    expect(useStaffInvite).toHaveBeenCalledTimes(1);
    expect(Object.keys(useStaffInvite.mock.calls[0][0]).sort()).toEqual(["accountKey", "bio", "displayName", "pin", "positionTitle", "token"]);
    db.used = { ok: false, code: "ACCOUNT_KEY_TAKEN" };
    const taken = await post(join());
    expect(taken.status).toBe(409);
    expect((await taken.json()).code).toBe("account_key_taken");
  });
});
