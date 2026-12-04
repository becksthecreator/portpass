import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "@/middleware";
import { isBusinessApi, isFutprepStaffApi, rejectCrossSiteChange } from "./sameOrigin";

// The Futprep staff APIs are also authorised by the PortPass sign-in now
// (the owner acting as CEO), so a change sent from another site, riding the
// owner's cookies, must be refused before any route runs.
function post(path: string, headers: Record<string, string>) {
  return new NextRequest(`https://portpassbahamas.com${path}`, {
    method: "POST",
    headers: { host: "portpassbahamas.com", cookie: "sb-test-auth-token=TEST; pp_admin_since=TEST", "content-type": "application/json", ...headers },
    body: JSON.stringify({ registrationId: 1, amountCents: 3500, method: "cash" }),
  });
}

describe("rejectCrossSiteChange", () => {
  it("refuses a change from another site, by Sec-Fetch-Site or by Origin", () => {
    expect(rejectCrossSiteChange(post("/api/futprep/staff/payments", { "sec-fetch-site": "cross-site" }))?.status).toBe(403);
    expect(rejectCrossSiteChange(post("/api/futprep/staff/payments", { "sec-fetch-site": "same-site" }))?.status).toBe(403);
    expect(rejectCrossSiteChange(post("/api/futprep/staff/payments", { origin: "https://evil.example.com" }))?.status).toBe(403);
  });

  it("lets the staff screens' own calls through", () => {
    expect(rejectCrossSiteChange(post("/api/futprep/staff/payments", { "sec-fetch-site": "same-origin" }))).toBeNull();
    expect(rejectCrossSiteChange(post("/api/futprep/staff/payments", { origin: "https://portpassbahamas.com" }))).toBeNull();
    expect(rejectCrossSiteChange(new NextRequest("https://portpassbahamas.com/api/futprep/staff/accounts", { headers: { "sec-fetch-site": "cross-site" } }))).toBeNull();
  });

  it("covers every Futprep staff API, and not the public forms", () => {
    expect(isFutprepStaffApi("/api/futprep/staff/accounts")).toBe(true);
    expect(isFutprepStaffApi("/api/futprep/programs")).toBe(true);
    expect(isFutprepStaffApi("/api/futprep/team/photo")).toBe(true);
    expect(isFutprepStaffApi("/api/futprep/registrations")).toBe(false);
  });
});

describe("middleware", () => {
  it("refuses a cross-site POST to a Futprep staff API carrying the owner's cookies", async () => {
    const res = await middleware(post("/api/futprep/staff/payments", { "sec-fetch-site": "cross-site", origin: "https://evil.example.com" }));
    expect(res.status).toBe(403);
    const res2 = await middleware(post("/api/futprep/staff/accounts", { origin: "https://evil.example.com" }));
    expect(res2.status).toBe(403);
  });

  it("lets a same-origin POST go on to the route", async () => {
    const res = await middleware(post("/api/futprep/staff/payments", { "sec-fetch-site": "same-origin" }));
    expect(res.status).not.toBe(403);
  });

  // Security & QA's follow-up to #322: My business's APIs ride the business
  // team's PortPass cookies, so another site can't post a class update (or
  // any other change) through them.
  it("refuses a cross-site POST to a My business API, and lets its own screens through", async () => {
    const path = "/api/business/orgs/7/class-posts";
    expect((await middleware(post(path, { "sec-fetch-site": "cross-site", origin: "https://evil.example.com" }))).status).toBe(403);
    expect((await middleware(post(path, { origin: "https://evil.example.com" }))).status).toBe(403);
    expect((await middleware(post(path, { "sec-fetch-site": "same-origin" }))).status).not.toBe(403);
  });
});

describe("isBusinessApi", () => {
  it("covers /api/business/* and nothing else", () => {
    expect(isBusinessApi("/api/business/orgs/7/class-posts")).toBe(true);
    expect(isBusinessApi("/api/business/orgs")).toBe(true);
    expect(isBusinessApi("/api/businesses")).toBe(false);
    expect(isBusinessApi("/business/test-biz/updates")).toBe(false);
  });
});
