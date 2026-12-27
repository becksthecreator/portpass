import { describe, expect, it } from "vitest";
import { crossSiteProblem, rejectCrossSite } from "./sameOrigin";

// Login CSRF (security review of #311): the /api/auth/* POST routes answer
// the site's own pages only.
const URL_ = "https://portpassbahamas.com/api/auth/password/signin";
const req = (headers: Record<string, string>) => new Request(URL_, { method: "POST", headers });

describe("crossSiteProblem", () => {
  it("lets the site's own fetch through", () => {
    expect(crossSiteProblem(req({ "content-type": "application/json", "sec-fetch-site": "same-origin", origin: "https://portpassbahamas.com" }))).toBeNull();
    expect(crossSiteProblem(req({ "content-type": "application/json; charset=utf-8" }))).toBeNull();
    expect(crossSiteProblem(req({ "content-type": "application/json", "sec-fetch-site": "none" }))).toBeNull();
  });

  it("refuses a form post (no JSON)", () => {
    expect(crossSiteProblem(req({ "content-type": "application/x-www-form-urlencoded" }))).toBe("content_type");
    expect(crossSiteProblem(req({}))).toBe("content_type");
  });

  it("refuses another site, by Sec-Fetch-Site or by Origin", () => {
    expect(crossSiteProblem(req({ "content-type": "application/json", "sec-fetch-site": "cross-site" }))).toBe("sec_fetch_site");
    expect(crossSiteProblem(req({ "content-type": "application/json", "sec-fetch-site": "same-site" }))).toBe("sec_fetch_site");
    expect(crossSiteProblem(req({ "content-type": "application/json", origin: "https://evil.example.com" }))).toBe("origin");
    expect(crossSiteProblem(req({ "content-type": "application/json", origin: "null" }))).toBe("origin");
  });

  it("lets sign-out post without a body, but still only from the site", () => {
    expect(crossSiteProblem(req({ "sec-fetch-site": "same-origin" }), { json: false })).toBeNull();
    expect(crossSiteProblem(req({ "sec-fetch-site": "cross-site" }), { json: false })).toBe("sec_fetch_site");
  });

  it("answers 403 with plain words", async () => {
    const res = rejectCrossSite(req({ "content-type": "text/plain" }));
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: "Please use the PortPass sign-in page." });
    expect(rejectCrossSite(req({ "content-type": "application/json" }))).toBeNull();
  });
});
