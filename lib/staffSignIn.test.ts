import { beforeEach, describe, expect, it, vi } from "vitest";

// The staff PIN sign-in limits (lib/staffSignIn.ts) with the attempt store
// faked: a locked account is refused before the PIN is even checked, a
// wrong PIN is counted, a right one clears the count, one address gets a
// bounded number of tries, and a burst of guesses sent at once gets no
// more than five to the PIN check. Each store call takes a round trip, as
// the database does, so requests sent together interleave as they would.
const store = vi.hoisted(() => ({
  failures: new Map<string, number>(),
  roundTrip: () => new Promise<void>((resolve) => setTimeout(resolve, 1)),
  afterResponse: [] as Promise<unknown>[],
}));

vi.mock("@/db/staffLoginAttempts", () => ({
  STAFF_LOGIN_MAX_FAILURES: 5,
  STAFF_LOGIN_WINDOW_MINUTES: 15,
  staffLoginLocked: vi.fn(async (area: string, key: string) => {
    await store.roundTrip();
    return (store.failures.get(`${area}:${key}`) ?? 0) >= 5;
  }),
  recordStaffLoginFailure: vi.fn(async (area: string, key: string) => {
    await store.roundTrip();
    store.failures.set(`${area}:${key}`, (store.failures.get(`${area}:${key}`) ?? 0) + 1);
    await store.roundTrip();
    return store.failures.get(`${area}:${key}`) ?? 0;
  }),
  clearStaffLoginFailures: vi.fn(async (area: string, key: string) => {
    await store.roundTrip();
    store.failures.delete(`${area}:${key}`);
  }),
}));

vi.mock("@/db/alerts", () => ({ recordFailedSignIn: vi.fn(async () => {}) }));

// Work handed to run after the answer has gone, kept so a test can wait
// for it and see that it was handed over rather than left running loose.
vi.mock("@/lib/afterResponse", () => ({
  afterResponse: vi.fn((work: () => Promise<unknown>) => {
    store.afterResponse.push(work());
  }),
}));

import { recordFailedSignIn } from "@/db/alerts";
import { afterResponse } from "@/lib/afterResponse";
import { staffSignIn } from "./staffSignIn";

let address = 0;
function attempt(accountKey: unknown, pin: unknown, ip?: string) {
  address += 1;
  return new Request("http://localhost/api/futprep/staff/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip ?? `10.0.${Math.floor(address / 250)}.${address % 250}` },
    body: JSON.stringify({ accountKey, pin }),
  });
}

const RIGHT_PIN = "482913";
const makeToken = vi.fn(async (accountKey: string, pin: string) => (pin === RIGHT_PIN ? `${accountKey}.coach.signature` : null));

beforeEach(() => {
  store.failures.clear();
  store.afterResponse.length = 0;
  makeToken.mockClear();
  vi.mocked(afterResponse).mockClear();
  vi.mocked(recordFailedSignIn).mockClear();
});

describe("staff PIN sign-in limits", () => {
  it("signs in with the right PIN and normalises the account name", async () => {
    const result = await staffSignIn(attempt("  Bex ", RIGHT_PIN), "futprep", makeToken);
    expect(result).toEqual({ ok: true, accountKey: "bex", token: "bex.coach.signature" });
  });

  it("locks the account after five wrong PINs, and then refuses even the right one without checking it", async () => {
    for (let i = 0; i < 5; i += 1) {
      const wrong = await staffSignIn(attempt("bex", "000000"), "futprep", makeToken);
      expect(wrong.ok).toBe(false);
      if (!wrong.ok) expect(wrong.response.status).toBe(401);
    }
    makeToken.mockClear();
    const locked = await staffSignIn(attempt("bex", RIGHT_PIN), "futprep", makeToken);
    expect(locked.ok).toBe(false);
    if (!locked.ok) {
      expect(locked.response.status).toBe(429);
      expect(locked.response.headers.get("Retry-After")).toBe("900");
      expect((await locked.response.json()).error).toMatch(/Too many wrong attempts/);
    }
    expect(makeToken).not.toHaveBeenCalled();
  });

  it("lets at most five of a burst of wrong PINs sent at once reach the PIN check", async () => {
    const burst = await Promise.all(Array.from({ length: 20 }, () => staffSignIn(attempt("bex", "000000"), "futprep", makeToken)));
    expect(makeToken.mock.calls.length).toBeLessThanOrEqual(5);
    const statuses = burst.map((result) => (result.ok ? 200 : result.response.status));
    expect(statuses.filter((status) => status === 401).length).toBeLessThanOrEqual(5);
    expect(statuses.every((status) => status === 401 || status === 429)).toBe(true);

    makeToken.mockClear();
    const after = await staffSignIn(attempt("bex", RIGHT_PIN), "futprep", makeToken);
    expect(after.ok).toBe(false);
    if (!after.ok) expect(after.response.status).toBe(429);
    expect(makeToken).not.toHaveBeenCalled();
  });

  it("counts a wrong PIN for the failed sign-ins alert once the answer has gone, and a right one not at all", async () => {
    await staffSignIn(attempt("bex", "000000", "203.0.113.20"), "futprep", makeToken);
    expect(afterResponse).toHaveBeenCalledTimes(1);
    await Promise.all(store.afterResponse);
    expect(recordFailedSignIn).toHaveBeenCalledWith("pin_failed", "203.0.113.20");

    vi.mocked(afterResponse).mockClear();
    vi.mocked(recordFailedSignIn).mockClear();
    expect((await staffSignIn(attempt("bex", RIGHT_PIN), "futprep", makeToken)).ok).toBe(true);
    expect(afterResponse).not.toHaveBeenCalled();
    expect(recordFailedSignIn).not.toHaveBeenCalled();
  });

  it("counts per account and per staff area", async () => {
    for (let i = 0; i < 5; i += 1) await staffSignIn(attempt("bex", "000000"), "futprep", makeToken);
    expect((await staffSignIn(attempt("alex", RIGHT_PIN), "futprep", makeToken)).ok).toBe(true);
    expect((await staffSignIn(attempt("bex", RIGHT_PIN), "weddings", makeToken)).ok).toBe(true);
  });

  it("clears the count on a correct PIN", async () => {
    for (let i = 0; i < 4; i += 1) await staffSignIn(attempt("bex", "000000"), "futprep", makeToken);
    expect((await staffSignIn(attempt("bex", RIGHT_PIN), "futprep", makeToken)).ok).toBe(true);
    expect(store.failures.get("futprep:bex")).toBeUndefined();
  });

  it("limits one address to 20 tries, whatever account names it uses", async () => {
    const ip = "203.0.113.9";
    let last = await staffSignIn(attempt("name-0", "000000", ip), "futprep", makeToken);
    for (let i = 1; i <= 20; i += 1) last = await staffSignIn(attempt(`name-${i}`, "000000", ip), "futprep", makeToken);
    expect(last.ok).toBe(false);
    if (!last.ok) expect(last.response.status).toBe(429);
  });

  it("never writes a PIN to the log or into an answer, right or wrong", async () => {
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn"), vi.spyOn(console, "info")].map((spy) => spy.mockImplementation(() => {}));
    const WRONG_PIN = "731904";
    const wrong = await staffSignIn(attempt("bex", WRONG_PIN), "futprep", makeToken);
    const right = await staffSignIn(attempt("bex", RIGHT_PIN), "futprep", makeToken);
    const answers = [wrong.ok ? "" : await wrong.response.text(), JSON.stringify(right)].join("\n");
    const logged = spies.flatMap((spy) => spy.mock.calls.map((call) => call.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "))).join("\n");
    for (const pin of [WRONG_PIN, RIGHT_PIN]) {
      expect(logged).not.toContain(pin);
      expect(answers).not.toContain(pin);
    }
    spies.forEach((spy) => spy.mockRestore());
  });

  it("asks for an account name, and treats a null body as none", async () => {
    const empty = await staffSignIn(attempt("", RIGHT_PIN), "futprep", makeToken);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.response.status).toBe(400);
    const nullBody = await staffSignIn(new Request("http://localhost/x", { method: "POST", body: "null" }), "futprep", makeToken);
    expect(nullBody.ok).toBe(false);
    if (!nullBody.ok) expect(nullBody.response.status).toBe(400);
  });
});

describe("Futprep staff passwords (28 Dec 2026)", () => {
  const PASSWORD = "test password 7!";
  const withPassword = vi.fn(async (accountKey: string, secret: string) => (secret === PASSWORD || secret === RIGHT_PIN ? `${accountKey}.coach.signature` : null));

  it("signs in with a password, and an old digit PIN still works", async () => {
    expect((await staffSignIn(attempt("bex", PASSWORD), "futprep", withPassword, "password")).ok).toBe(true);
    expect((await staffSignIn(attempt("alex", RIGHT_PIN), "futprep", withPassword, "password")).ok).toBe(true);
  });

  it("says password on Futprep and PIN on the Wedding Desk", async () => {
    const futprep = await staffSignIn(attempt("bex", "wrong-password"), "futprep", withPassword, "password");
    const weddings = await staffSignIn(attempt("bex", "000000"), "weddings", withPassword);
    if (futprep.ok || weddings.ok) throw new Error("expected a refusal");
    expect((await futprep.response.json()).error).toBe("That account name or password is incorrect.");
    expect((await weddings.response.json()).error).toBe("That account name or PIN is incorrect.");
  });

  it("counts characters as the password rule does: 64 emoji are hashed, 65 are not", async () => {
    const withPassword = vi.fn(async () => "token");
    await staffSignIn(attempt("bex", "🔑".repeat(64)), "futprep", withPassword, "password");
    expect(withPassword).toHaveBeenCalledTimes(1);
    await staffSignIn(attempt("alex", "🔑".repeat(65)), "futprep", withPassword, "password");
    expect(withPassword).toHaveBeenCalledTimes(1);
  });

  it("hashes a 64-character password but never a longer one", async () => {
    withPassword.mockClear();
    await staffSignIn(attempt("bex", "p".repeat(64)), "futprep", withPassword, "password");
    expect(withPassword).toHaveBeenCalledTimes(1);
    await staffSignIn(attempt("alex", "p".repeat(65)), "futprep", withPassword, "password");
    expect(withPassword).toHaveBeenCalledTimes(1);
  });
});
