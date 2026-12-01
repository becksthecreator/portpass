import { NextResponse } from "next/server";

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
export function rejectCrossSite(request: Request): NextResponse | null {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return null;
  if (!isCrossSite(request)) return null;
  return NextResponse.json({ error: "That request came from another site, so it was refused." }, { status: 403 });
}

// The Futprep staff APIs, which a PIN session or (as the PortPass owner) a
// PortPass sign-in authorises. Every change to them goes through
// rejectCrossSite in middleware.ts.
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
