import { NextResponse } from "next/server";

// Login CSRF (security review of #311): the sign-in routes only answer the
// site's own pages. A cross-site form or script can't make a visitor's
// browser sign in, sign up or confirm on someone else's say-so. Used by the
// /api/auth/* POST routes only; lib/api/body.ts is left as it is.
//
// * Content-Type must be application/json (a plain HTML form can't send it
//   cross-site without a preflight), unless `json: false` (sign-out, which
//   posts no body).
// * Sec-Fetch-Site, when the browser sends it, must be same-origin or none.
// * Origin, when present, must be this request's own origin.
export function crossSiteProblem(request: Request, options: { json?: boolean } = {}): string | null {
  const { json = true } = options;
  if (json) {
    const type = request.headers.get("content-type") ?? "";
    if (!/^application\/json\b/i.test(type.trim())) return "content_type";
  }
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return "sec_fetch_site";
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return "origin";
  return null;
}

export function rejectCrossSite(request: Request, options: { json?: boolean } = {}): NextResponse | null {
  const problem = crossSiteProblem(request, options);
  if (!problem) return null;
  console.warn("auth_cross_site_refused", { problem });
  return NextResponse.json({ error: "Please use the PortPass sign-in page." }, { status: 403 });
}

// Middleware (#323, #325): a change to the Futprep staff APIs or My
// business APIs from another site is refused. No content-type rule here:
// those routes also take photo uploads (multipart). The sign-in routes use
// the stricter rejectCrossSite above.
//
// A browser says where a request came from: Sec-Fetch-Site on every modern
// browser, Origin on any cross-origin POST. A change sent from another site
// (a page that posts a form or calls fetch at PortPass, riding the visitor's
// cookies) is refused. A request with neither header did not come from a
// page in a browser (a script, a test), so it carries no browser cookies to
// abuse and is let through to the route's own sign-in check.
export function isCrossSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== (request.headers.get("host") ?? new URL(request.url).host);
  } catch {
    return true;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Null when the request may go on; a 403 when a change comes from another site.
export function rejectCrossSiteChange(request: Request): NextResponse | null {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return null;
  if (!isCrossSite(request)) return null;
  return NextResponse.json({ error: "That request came from another site, so it was refused." }, { status: 403 });
}

// The Futprep staff APIs, which a PIN session or (as the PortPass owner) a
// PortPass sign-in authorises. Every change to them goes through
// rejectCrossSiteChange in middleware.ts.
const FUTPREP_STAFF_API_PREFIXES = ["/api/futprep/staff/", "/api/futprep/programs", "/api/futprep/team"];
export function isFutprepStaffApi(pathname: string): boolean {
  return FUTPREP_STAFF_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

// My business's APIs (/api/business/*), which the business's own signed-in
// owner, admin or staff call from its screens. A change from another site,
// riding their PortPass cookies, is refused the same way (Security & QA's
// follow-up to #322).
export function isBusinessApi(pathname: string): boolean {
  return pathname.startsWith("/api/business/");
}
