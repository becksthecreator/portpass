import { NextResponse } from "next/server";
import { isKnownSectionSlug } from "@/db/categories";
import { cleanSignupSource } from "@/lib/memberPerks";
import { normalizePhoneE164 } from "@/lib/phone";

function str(body: Record<string, unknown>, key: string, max: number): string {
  return typeof body[key] === "string" ? body[key].trim().slice(0, max) : "";
}

// What someone typed at sign-up (name, phone, business intent, section,
// where the link came from), checked and shaped as Supabase user_metadata.
// It rides along with the new account and is read back on the first
// sign-in (lib/auth/bootstrap.ts). Shared by the password sign-up and the
// emailed-code route the test scripts still use.
export async function readSignupDetails(body: Record<string, unknown>): Promise<{ ok: true; data: Record<string, string> } | { ok: false; response: NextResponse }> {
  const fullName = str(body, "fullName", 120);
  const phoneRaw = str(body, "phone", 40);
  const phoneE164 = phoneRaw ? normalizePhoneE164(phoneRaw) : null;
  if (phoneRaw && !phoneE164) return { ok: false, response: NextResponse.json({ error: "Enter a phone number we can reach, like 423-8161 or +1 242 423 8161." }, { status: 400 }) };
  const intent = str(body, "intent", 20);
  const businessName = str(body, "businessName", 150);
  const section = str(body, "section", 40);
  if (section && !(await isKnownSectionSlug(section))) return { ok: false, response: NextResponse.json({ error: "Choose a section." }, { status: 400 }) };

  const data: Record<string, string> = {};
  if (fullName) data.full_name = fullName;
  if (phoneE164) data.phone_e164 = phoneE164;
  if (intent === "business" || intent === "customer") data.intent = intent;
  if (businessName) data.business_name = businessName;
  if (section) data.section = section;
  // Where the sign-up link came from, as a short tag (never an identifier).
  const source = cleanSignupSource(str(body, "source", 40));
  if (source) data.signup_source = source;
  return { ok: true, data };
}
