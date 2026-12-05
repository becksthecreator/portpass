import { getSupabaseAdmin, throwIfSupabaseError } from "./supabase";
import { normalizePhoneE164 } from "@/lib/phone";
import { PROMOTIONS_WORDING, type PromotionChannel, type PromotionChoice, type PromotionSource } from "@/lib/promotions";

// Offers and news consent (lib/promotions.ts). Service role only.

export type PromotionContact = {
  id: number;
  email: string | null;
  phoneE164: string | null;
  userId: string | null;
  emailOptIn: boolean;
  emailChangedAt: string | null;
  textOptIn: boolean;
  textChangedAt: string | null;
  unsubscribeToken: string;
};

const COLUMNS = "id,email,phone_e164,user_id,email_opt_in,email_changed_at,text_opt_in,text_changed_at,unsubscribe_token";

function toContact(row: Record<string, unknown>): PromotionContact {
  return {
    id: Number(row.id),
    email: (row.email as string | null) ?? null,
    phoneE164: (row.phone_e164 as string | null) ?? null,
    userId: (row.user_id as string | null) ?? null,
    emailOptIn: row.email_opt_in === true,
    emailChangedAt: (row.email_changed_at as string | null) ?? null,
    textOptIn: row.text_opt_in === true,
    textChangedAt: (row.text_changed_at as string | null) ?? null,
    unsubscribeToken: row.unsubscribe_token as string,
  };
}

// A yes to email counts (export, sending) only when it came from someone
// who proved the address is theirs: at sign-up (after the email code) or on
// My account. A yes typed on a booking or registration form could be for
// anyone's address, so it is stored but not used until that person confirms
// it on My account (Security & QA, #330 L1).
export const CONFIRMED_EMAIL_SOURCES: readonly PromotionSource[] = ["signup", "account"];

type ConsentEvent = { channel: string; granted: boolean; source: string; wording_version: number; created_at: string; id?: number };

function latestEmailEvent(events: ConsentEvent[]): ConsentEvent | undefined {
  return events
    .filter((event) => event.channel === "email")
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || (b.id ?? 0) - (a.id ?? 0))[0];
}

function isConfirmedYes(event: ConsentEvent | undefined): boolean {
  return Boolean(event?.granted && CONFIRMED_EMAIL_SOURCES.includes(event.source as PromotionSource));
}

// True when this contact's current yes to email is a confirmed one.
export async function emailYesIsConfirmed(contactId: number): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from("promotion_consent_events")
    .select("id,channel,granted,source,wording_version,created_at")
    .eq("contact_id", contactId)
    .eq("channel", "email")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  throwIfSupabaseError(error, "Could not load contact preferences");
  return isConfirmedYes((data ?? [])[0] as ConsentEvent | undefined);
}

function cleanEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase() ?? "";
  return value.includes("@") ? value.slice(0, 254) : null;
}

// The contact for this account, or else for this email.
export async function findPromotionContact(who: { userId?: string | null; email?: string | null }): Promise<PromotionContact | null> {
  const supabase = getSupabaseAdmin();
  if (who.userId) {
    const { data, error } = await supabase.from("promotion_contacts").select(COLUMNS).eq("user_id", who.userId).maybeSingle();
    throwIfSupabaseError(error, "Could not load contact preferences");
    if (data) return toContact(data);
  }
  const email = cleanEmail(who.email);
  if (email) {
    const { data, error } = await supabase.from("promotion_contacts").select(COLUMNS).eq("email", email).maybeSingle();
    throwIfSupabaseError(error, "Could not load contact preferences");
    if (data) return toContact(data);
  }
  return null;
}

// Records what a person chose. `onlyYes` is for the forms (sign-up,
// registration, booking): an unticked box there changes nothing, so a
// later booking never quietly undoes an earlier yes; saying no is done on
// My account or with the unsubscribe link. A text yes needs a phone number.
// Nothing is stored for someone who only ever said no.
export async function recordPromotionChoice(input: {
  userId?: string | null;
  email?: string | null;
  phoneE164?: string | null;
  choice: Partial<PromotionChoice>;
  source: PromotionSource;
  onlyYes?: boolean;
}): Promise<PromotionContact | null> {
  const supabase = getSupabaseAdmin();
  const email = cleanEmail(input.email);
  const phone = input.phoneE164 ? normalizePhoneE164(input.phoneE164) : null;
  let contact = await findPromotionContact({ userId: input.userId, email });

  const wanted: Array<[PromotionChannel, boolean]> = [];
  for (const channel of ["email", "text"] as const) {
    const value = input.choice[channel];
    if (value === undefined) continue;
    if (input.onlyYes && !value) continue;
    if (channel === "email" && value && !(email ?? contact?.email)) continue;
    if (channel === "text" && value && !(phone ?? contact?.phoneE164)) continue;
    wanted.push([channel, value]);
  }
  const changes = wanted.filter(([channel, value]) => (channel === "email" ? contact?.emailOptIn ?? false : contact?.textOptIn ?? false) !== value);
  // A confirmed yes (sign-up or My account) on top of a form's unconfirmed
  // yes is recorded, so it counts from now on.
  if (contact?.emailOptIn && input.choice.email === true && CONFIRMED_EMAIL_SOURCES.includes(input.source) && !(await emailYesIsConfirmed(contact.id))) {
    changes.push(["email", true]);
  }
  if (!changes.length) return contact;

  if (!contact) {
    if (!email && !input.userId) return null;
    const { data, error } = await supabase
      .from("promotion_contacts")
      .insert({ email, user_id: input.userId ?? null, phone_e164: phone })
      .select(COLUMNS)
      .single();
    if (error?.code === "23505") {
      contact = await findPromotionContact({ userId: input.userId, email });
    } else {
      throwIfSupabaseError(error, "Could not save contact preferences");
      contact = data ? toContact(data) : null;
    }
    if (!contact) throw new Error("Could not save contact preferences");
  }

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {};
  if (input.userId && !contact.userId) patch.user_id = input.userId;
  if (email && !contact.email) {
    // Only when no other contact has this email already.
    const { data: other } = await supabase.from("promotion_contacts").select("id").eq("email", email).maybeSingle();
    if (!other) patch.email = email;
  }
  // A public form can add a number to a contact that has none, never
  // replace one: only the person themself, on My account, changes it.
  if (phone && phone !== contact.phoneE164 && (input.source === "account" || !contact.phoneE164)) patch.phone_e164 = phone;
  for (const [channel, value] of changes) {
    patch[`${channel}_opt_in`] = value;
    patch[`${channel}_changed_at`] = now;
  }
  const { data: saved, error: saveError } = await supabase.from("promotion_contacts").update(patch).eq("id", contact.id).select(COLUMNS).single();
  throwIfSupabaseError(saveError, "Could not save contact preferences");

  const { error: eventError } = await supabase.from("promotion_consent_events").insert(
    changes.map(([channel, granted]) => ({ contact_id: contact!.id, channel, granted, wording_version: PROMOTIONS_WORDING.version, source: input.source })),
  );
  throwIfSupabaseError(eventError, "Could not record the choice");
  return saved ? toContact(saved) : contact;
}

// The one-click unsubscribe: stops offers and news by email for whoever the
// token belongs to. True when the token is real (already off counts).
export async function unsubscribeByToken(token: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from("promotion_contacts").select(COLUMNS).eq("unsubscribe_token", token).maybeSingle();
  throwIfSupabaseError(error, "Could not load the unsubscribe link");
  if (!data) return false;
  const contact = toContact(data);
  if (!contact.emailOptIn) return true;
  const now = new Date().toISOString();
  const { error: saveError } = await supabase.from("promotion_contacts").update({ email_opt_in: false, email_changed_at: now }).eq("id", contact.id);
  throwIfSupabaseError(saveError, "Could not unsubscribe");
  const { error: eventError } = await supabase
    .from("promotion_consent_events")
    .insert({ contact_id: contact.id, channel: "email", granted: false, wording_version: PROMOTIONS_WORDING.version, source: "unsubscribe" });
  throwIfSupabaseError(eventError, "Could not record the unsubscribe");
  return true;
}

export type EmailOptIn = { email: string; since: string; source: string; wordingVersion: number };

// Everyone who currently says a confirmed yes to offers and news by email
// (CONFIRMED_EMAIL_SOURCES), newest first, with when, where and under which
// wording they said it. For the founders' export only (Admin), nothing else.
export async function listEmailOptIns(): Promise<EmailOptIn[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("promotion_contacts")
    .select("email,email_changed_at,promotion_consent_events(id,channel,granted,source,wording_version,created_at)")
    .eq("email_opt_in", true)
    .not("email", "is", null)
    .order("email_changed_at", { ascending: false })
    .limit(10000);
  throwIfSupabaseError(error, "Could not list who said yes");
  return (data ?? []).flatMap((row) => {
    const latest = latestEmailEvent((row.promotion_consent_events ?? []) as ConsentEvent[]);
    if (!latest || !isConfirmedYes(latest)) return [];
    return [{ email: row.email as string, since: (row.email_changed_at as string | null) ?? "", source: latest.source, wordingVersion: latest.wording_version }];
  });
}

// For the public forms: records only boxes that are ticked, and never fails
// the form itself (the booking or registration matters more than this).
export async function saveFormPromotions(input: { userId?: string | null; email?: string | null; phoneE164?: string | null; choice: PromotionChoice; source: "signup" | "registration" | "booking" }): Promise<void> {
  if (!input.choice.email && !input.choice.text) return;
  try {
    await recordPromotionChoice({ ...input, onlyYes: true });
  } catch (error) {
    console.error("promotions: form choice not saved", { source: input.source, code: (error as { code?: string } | null)?.code ?? "" });
  }
}
