// The waitlist for a programme that isn't open yet (10 Dec 2026, Bex via
// HQ): a parent leaves a name and an email or a phone. No child's details,
// and nothing is ever sent to them: the business gets in touch when the
// programme opens (migration 202610280025).

export type ProgrammeInterestInput = { organizationSlug: string; programSlug: string; parentName: string; parentEmail: string | null; parentPhone: string | null };

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

// What the form sent, checked; or the one thing to tell the parent.
export function parseProgrammeInterest(body: Record<string, unknown>): { ok: true; value: ProgrammeInterestInput } | { ok: false; error: string } {
  const organizationSlug = text(body.organizationSlug, 80).toLowerCase();
  const programSlug = text(body.programSlug, 80).toLowerCase();
  if (!/^[a-z0-9-]+$/.test(organizationSlug) || !/^[a-z0-9-]+$/.test(programSlug)) return { ok: false, error: "Choose a programme." };
  const parentName = text(body.parentName, 120);
  if (!parentName) return { ok: false, error: "Tell us your name." };
  const email = text(body.parentEmail, 254).toLowerCase();
  const phone = text(body.parentPhone, 40);
  if (!email && !phone) return { ok: false, error: "Leave an email or a phone number so they can reach you." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address, or leave it blank." };
  if (phone && !/^[+()\d\s.-]{7,40}$/.test(phone)) return { ok: false, error: "Enter a valid phone number, or leave it blank." };
  return { ok: true, value: { organizationSlug, programSlug, parentName, parentEmail: email || null, parentPhone: phone || null } };
}
