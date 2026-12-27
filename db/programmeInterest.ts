import { getSupabaseAdmin, throwIfSupabaseError } from "./supabase";
import type { ProgrammeInterestInput } from "@/lib/programmeInterest";

// Programmes shown on a business's page as "Join the waitlist": marked
// coming soon, active, and not public (a public one is registrable and gets
// a class card instead). The card shows the name, the ages unless they're
// switched off, and the day, time and place only when switched on
// (migrations 202610280025 and 202610280026), with its note when one is set.
export type ComingProgramme = {
  id: number; slug: string; name: string; ageMin: number | null; ageMax: number | null;
  showAges: boolean; showSchedule: boolean; day: string; startTime: string; endTime: string | null; location: string; note: string | null;
};

export async function listComingProgrammes(organizationId: number): Promise<ComingProgramme[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("programs")
    .select("id,slug,name,age_min,age_max,waitlist_show_ages,waitlist_show_schedule,waitlist_note,day_of_week,start_time,end_time,location")
    .eq("organization_id", organizationId)
    .eq("coming_soon", true)
    .eq("active", true)
    .eq("is_public", false)
    .order("id", { ascending: true });
  throwIfSupabaseError(error, "Could not load coming programmes");
  return (data ?? []).map((row) => ({
    id: Number(row.id), slug: String(row.slug), name: String(row.name), ageMin: row.age_min === null ? null : Number(row.age_min), ageMax: row.age_max === null ? null : Number(row.age_max),
    showAges: row.waitlist_show_ages !== false, showSchedule: row.waitlist_show_schedule === true,
    day: String(row.day_of_week ?? ""), startTime: String(row.start_time ?? ""), endTime: (row.end_time as string | null) ?? null, location: String(row.location ?? ""),
    note: typeof row.waitlist_note === "string" && row.waitlist_note.trim() ? row.waitlist_note.trim() : null,
  }));
}

// Saves one waitlist entry, for a programme that is still coming soon.
// False when the programme isn't one (closed, opened, or never was).
export async function addProgrammeInterest(input: ProgrammeInterestInput): Promise<boolean> {
  const db = getSupabaseAdmin();
  const { data: org, error: orgError } = await db.from("organizations").select("id").eq("slug", input.organizationSlug).eq("is_published", true).maybeSingle();
  throwIfSupabaseError(orgError, "Could not look up the business");
  if (!org) return false;
  const coming = await listComingProgrammes(Number(org.id));
  const programme = coming.find((row) => row.slug === input.programSlug);
  if (!programme) return false;
  const { error } = await db.from("programme_interest").insert({ organization_id: org.id, program_id: programme.id, parent_name: input.parentName, parent_email: input.parentEmail, parent_phone: input.parentPhone });
  throwIfSupabaseError(error, "Could not save the waitlist entry");
  return true;
}

export type ProgrammeInterestRow = { id: number; programName: string; parentName: string; parentEmail: string | null; parentPhone: string | null; createdAt: string };

// The business's waitlist, newest first, for its registration desk.
export async function listProgrammeInterest(organizationId: number): Promise<ProgrammeInterestRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("programme_interest")
    .select("id,parent_name,parent_email,parent_phone,created_at,programs(name)")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(500);
  throwIfSupabaseError(error, "Could not load the waitlist");
  return (data ?? []).map((row) => {
    const program = row.programs as { name?: string } | { name?: string }[] | null;
    const programName = (Array.isArray(program) ? program[0]?.name : program?.name) ?? "";
    return { id: Number(row.id), programName, parentName: String(row.parent_name), parentEmail: (row.parent_email as string | null) ?? null, parentPhone: (row.parent_phone as string | null) ?? null, createdAt: String(row.created_at) };
  });
}
