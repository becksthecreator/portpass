import { NextRequest, NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { addProgrammeInterest } from "@/db/programmeInterest";
import { parseProgrammeInterest } from "@/lib/programmeInterest";

// "Join the waitlist" on a business's page (migration 202610280025). It
// saves a parent's name and an email or a phone for a programme that is
// coming soon; nothing is sent to anyone.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_ATTEMPTS = 6;
const attemptsByIp = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string) {
  const now = Date.now();
  const entry = attemptsByIp.get(ip);
  if (!entry || entry.resetAt < now) {
    attemptsByIp.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX_ATTEMPTS;
}

const Body = bodyOf(["organizationSlug", "programSlug", "parentName", "parentEmail", "parentPhone", "website"]);

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const body = read.value as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  // A field people never see: a form that fills it is a bot. Answered as
  // if saved, and nothing is.
  if (typeof body.website === "string" && body.website.trim()) return NextResponse.json({ ok: true }, { status: 201 });
  const parsed = parseProgrammeInterest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const saved = await addProgrammeInterest(parsed.value);
    if (!saved) return NextResponse.json({ error: "This programme isn't taking a waitlist now." }, { status: 404 });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("programme interest: could not save", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Could not save this. Please try again." }, { status: 500 });
  }
}
