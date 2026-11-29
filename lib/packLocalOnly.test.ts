import { describe, expect, it } from "vitest";
import { assertPackLocalOnly, packLocalOnlyProblem } from "./packLocalOnly.mjs";

// The Futprep shareholder pack's guard (Security on #309): the pack seed
// writes with the secret key, so it refuses anything but the local stack,
// says which check failed, and never repeats a URL or a key.
const jwt = (payload: Record<string, unknown>) =>
  [Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"), Buffer.from(JSON.stringify(payload)).toString("base64url"), "signature"].join(".");
const LOCAL_KEY = jwt({ iss: "supabase-demo", role: "service_role", exp: 1983812996 });
const local = { SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_SECRET_KEY: LOCAL_KEY, SUPABASE_PUBLISHABLE_KEY: jwt({ iss: "supabase-demo", role: "anon" }) };

describe("the shareholder pack's local-only guard", () => {
  it.each([["127.0.0.1", "http://127.0.0.1:54321"], ["localhost", "http://localhost:54321"], ["::1", "http://[::1]:54321"], ["https", "https://localhost:54321"]])("lets the local stack through (%s)", (_, url) => {
    expect(packLocalOnlyProblem({ ...local, SUPABASE_URL: url })).toBeNull();
  });

  it("lets the local stack's opaque keys through", () => {
    expect(packLocalOnlyProblem({ ...local, SUPABASE_SECRET_KEY: "sb_secret_localdefault", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_localdefault" })).toBeNull();
  });

  it.each([
    ["no address", { SUPABASE_URL: undefined }, "SUPABASE_URL is not set"],
    ["a hosted project", { SUPABASE_URL: "https://abcdefghijklmnop.supabase.co" }, "hosted Supabase address"],
    ["production's ref", { SUPABASE_URL: "http://127.0.0.1:54321/cdckqdftrhkwkhvomqwg" }, "production project"],
    ["localhost as a subdomain", { SUPABASE_URL: "https://localhost.example.com" }, "not http(s) on localhost"],
    ["another scheme", { SUPABASE_URL: "ftp://127.0.0.1:54321" }, "not http(s) on localhost"],
    ["a hosted public address", { NEXT_PUBLIC_SUPABASE_URL: "https://example.org" }, "NEXT_PUBLIC_SUPABASE_URL"],
    ["a project ref", { SUPABASE_PROJECT_REF: "abcdefghijklmnop" }, "SUPABASE_PROJECT_REF"],
    ["Vercel production", { VERCEL_ENV: "production" }, "VERCEL_ENV"],
    ["Vercel", { VERCEL: "1" }, "VERCEL is 1"],
    ["a hosted project's key", { SUPABASE_SECRET_KEY: jwt({ iss: "supabase", ref: "abcdefghijklmnop", role: "service_role" }) }, "SUPABASE_SECRET_KEY belongs to a hosted project"],
    ["a key from elsewhere", { SUPABASE_PUBLISHABLE_KEY: jwt({ iss: "someone-else", role: "anon" }) }, "SUPABASE_PUBLISHABLE_KEY was not issued"],
    ["production's ref in a key", { SUPABASE_SECRET_KEY: "sb_secret_cdckqdftrhkwkhvomqwg" }, "SUPABASE_SECRET_KEY names the production project"],
  ])("refuses %s", (_, change, reason) => {
    expect(packLocalOnlyProblem({ ...local, ...change })).toContain(reason);
  });

  it("throws without repeating the address or the key", () => {
    const url = "https://abcdefghijklmnop.supabase.co";
    const run = () => assertPackLocalOnly({ ...local, SUPABASE_URL: url });
    expect(run).toThrow(/Refusing to run the Futprep shareholder pack/);
    try {
      run();
    } catch (error) {
      expect(String(error)).not.toContain(url);
      expect(String(error)).not.toContain(LOCAL_KEY);
    }
  });

  it("allows a local NEXT_PUBLIC_SUPABASE_URL", () => {
    expect(packLocalOnlyProblem({ ...local, NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321" })).toBeNull();
  });
});
