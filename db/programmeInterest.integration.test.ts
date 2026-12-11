import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertLocalSupabase } from "@/lib/localStackOnly.mjs";
import { addProgrammeInterest, listComingProgrammes, listProgrammeInterest } from "./programmeInterest";

// The waitlist (migration 202610280025) against the local Supabase stack: a
// TEST business with one coming-soon programme and one public one, TEST
// parents at @example.com, all deleted afterwards. Local stack only.
const db = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const tag = crypto.randomUUID().slice(0, 6);
const slug = `test-delete-waitlist-${tag}`;
let orgId = 0;

const programme = (suffix: string, extra: Record<string, unknown>) => ({
  organization_id: orgId, slug: `${slug}-${suffix}`, name: `TEST — delete ${suffix}`, program_type: "term", audience: "children", age_min: 6, age_max: 9, coed: true,
  location: "TEST field", day_of_week: "Saturday", start_time: "11:00 AM", end_time: "12:00 PM", capacity: 16, active: true, ...extra,
});

beforeAll(async () => {
  assertLocalSupabase();
  const { data: org, error } = await db().from("organizations").insert({ name: `TEST — delete waitlist ${tag}`, slug, primary_category: "sports-fitness", status: "approved", one_liner: "TEST — delete.", whatsapp_e164: "+12425550104", payment_methods: ["cash"] }).select("id").single();
  expect(error).toBeNull();
  orgId = Number(org!.id);
  await db().from("offerings").insert({ organization_id: orgId, type: "service", slug: `${slug}-session`, name: "TEST session", price_cents: 1000, is_published: true });
  await db().from("organizations").update({ is_published: true, status: "live" }).eq("id", orgId);
  const { error: programmeError } = await db().from("programs").insert([programme("coming", { is_public: false, coming_soon: true }), programme("open", { is_public: true, coming_soon: true }), programme("hidden", { is_public: false, coming_soon: false })]);
  expect(programmeError).toBeNull();
});

afterAll(async () => {
  if (!orgId) return;
  await db().from("programme_interest").delete().eq("organization_id", orgId);
  await db().from("programs").delete().eq("organization_id", orgId);
  await db().from("offerings").delete().eq("organization_id", orgId);
  await db().from("organizations").delete().eq("id", orgId);
});

describe("the programme waitlist", () => {
  it("lists only active, non-public programmes marked coming soon", async () => {
    const coming = await listComingProgrammes(orgId);
    expect(coming.map((row) => row.slug)).toEqual([`${slug}-coming`]);
    // 0026's defaults: the ages show, the day, time and place don't.
    expect(coming[0]).toMatchObject({ showAges: true, showSchedule: false, day: "Saturday", startTime: "11:00 AM", location: "TEST field", note: null });
  });

  it("saves a parent for a coming programme, and refuses a public or hidden one", async () => {
    const parent = { organizationSlug: slug, parentName: "TEST — delete Parent", parentEmail: `test-delete-${tag}@example.com`, parentPhone: "242-555-0105" };
    expect(await addProgrammeInterest({ ...parent, programSlug: `${slug}-coming` })).toBe(true);
    expect(await addProgrammeInterest({ ...parent, programSlug: `${slug}-open` })).toBe(false);
    expect(await addProgrammeInterest({ ...parent, programSlug: `${slug}-hidden` })).toBe(false);
    const rows = await listProgrammeInterest(orgId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ programName: "TEST — delete coming", parentName: "TEST — delete Parent", parentPhone: "242-555-0105" });
  });

  it("can't be read or written by a browser role", async () => {
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await anon.from("programme_interest").select("id").eq("organization_id", orgId);
    expect(data ?? []).toEqual([]);
    const { error } = await anon.from("programme_interest").insert({ organization_id: orgId, program_id: 1, parent_name: "x", parent_email: "x@example.com" });
    expect(error).not.toBeNull();
  });

  it("needs an email or a phone", async () => {
    const { data: coming } = await db().from("programs").select("id").eq("slug", `${slug}-coming`).single();
    const { error } = await db().from("programme_interest").insert({ organization_id: orgId, program_id: coming!.id, parent_name: "TEST — delete" });
    expect(error).not.toBeNull();
  });
});
