import { normalizePhoneE164 } from "@/lib/phone";

// Phase 1 of texting parents (29 Nov 2026): a coach or admin taps
// "WhatsApp" or "Text" beside a parent and their OWN phone opens with a
// ready-made message. They press send themselves; PortPass sends nothing
// (rules 4 and 5). The messages only ever name the parent, the child's first
// name, the class, the day, the time and the place: never health, allergy,
// medication, emergency or payment-amount details (rule 3).

export type ParentMessageKind = "late" | "cancelled" | "reminder" | "payment" | "blank";

export const PARENT_MESSAGE_LABELS: Record<ParentMessageKind, string> = {
  late: "Running late",
  cancelled: "Class cancelled",
  reminder: "Reminder",
  payment: "Payment reminder",
  blank: "Just say hi",
};

export type ParentMessageContext = {
  parentName: string | null;
  childName: string;
  className: string;
  date?: string | null; // YYYY-MM-DD
  time?: string | null; // "9:00 AM" or "09:00"
  place?: string | null;
  from?: string | null; // the staff member's name
};

const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";

function day(date: string | null | undefined): string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  // Built by hand so it reads the same on every phone and server.
  const parsed = new Date(`${date}T12:00:00Z`);
  const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][parsed.getUTCDay()];
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][parsed.getUTCMonth()];
  return `${weekday} ${parsed.getUTCDate()} ${month}`;
}

export function parentMessage(kind: ParentMessageKind, ctx: ParentMessageContext): string {
  const parent = firstName(ctx.parentName);
  const child = firstName(ctx.childName) || "your child";
  const hello = parent ? `Hi ${parent}` : "Hi";
  const from = ctx.from?.trim() ? `, it's ${ctx.from.trim()} from Futprep` : ", it's Futprep";
  const when = [day(ctx.date), ctx.time?.trim()].filter(Boolean).join(" at ");
  const session = `${ctx.className}${when ? ` on ${when}` : ""}`;
  switch (kind) {
    case "late":
      return `${hello}${from}. We're running a few minutes late for ${session}. Thanks for your patience, see ${child} soon!`;
    case "cancelled":
      return `${hello}${from}. Sorry, ${session} is cancelled. We'll let you know about the next one.`;
    case "reminder":
      return `${hello}${from}. A reminder that ${child} has ${session}${ctx.place?.trim() ? ` at ${ctx.place.trim()}` : ""}. See you there!`;
    case "payment":
      return `${hello}${from}. A friendly reminder that ${child}'s fees for ${ctx.className} are still open. You can pay by cash or bank transfer; reply here if you have any questions.`;
    case "blank":
      return `${hello}${from}, about ${child} and ${ctx.className}: `;
  }
}

// Digits WhatsApp wants (country code first, no plus), or null when the
// number can't be read. Bahamian numbers typed without a code are read
// Bahamas-first (lib/phone.ts).
export function messagingNumber(phone: string | null | undefined): string | null {
  const e164 = phone ? normalizePhoneE164(phone) : null;
  return e164 ? e164.replace(/\D/g, "") : null;
}

export function whatsappHref(phone: string | null | undefined, text: string): string | null {
  const digits = messagingNumber(phone);
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}

// "sms:+1242...?&body=" opens the Messages app with the text filled in on
// both iPhone and Android.
export function smsHref(phone: string | null | undefined, text: string): string | null {
  const digits = messagingNumber(phone);
  return digits ? `sms:+${digits}?&body=${encodeURIComponent(text)}` : null;
}
