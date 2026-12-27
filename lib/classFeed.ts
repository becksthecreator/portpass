import { futprepEmailButton, futprepEmailShell } from "@/lib/futprepEmail";

// The class feed's rules and its email, kept pure so they are tested
// without a database. db/classFeed.ts reads and writes the posts;
// app/api/futprep/staff/class-posts sends the emails.

export const POST_MAX = 2000;

// Who is "in the class" for the feed (Security & QA, 23 Nov): a confirmed
// place, or a taster child, whose parent wants to hear about the Saturday
// too. Not pending ones: a registration can be made up, with any email, and
// pending would let a stranger read the class and get its emails.
// Waitlisted and cancelled families don't either.
export const FEED_STATUSES = ["confirmed", "trial"] as const;

// At most this many updates are emailed to one class in an hour, so a
// mistaken or misused login can't flood the families (Security & QA).
export const EMAILED_POSTS_PER_CLASS_PER_HOUR = 3;

// A coach (or a business's staff member) removes only their own update;
// Futprep's admin or CEO, or a business's owner or admin, any.
export function canRemovePost(role: string, account: string, authorAccount: string): boolean {
  return role === "admin" || role === "ceo" || role === "org_owner" || role === "org_admin" || account === authorAccount;
}

export type PostCheck = { ok: true; body: string } | { ok: false; error: string };

// Trims the text, keeps the coach's line breaks (at most two blank lines
// in a row) and refuses an empty or over-long post.
export function checkPostBody(raw: unknown): PostCheck {
  if (typeof raw !== "string") return { ok: false, error: "Write the update first." };
  const body = raw.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
  if (!body) return { ok: false, error: "Write the update first." };
  if (body.length > POST_MAX) return { ok: false, error: `Keep it under ${POST_MAX} characters (this one is ${body.length}).` };
  return { ok: true, body };
}

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// "Futprep Kickers, Term 2"
export function classLabel(programName: string, termName: string): string {
  return termName ? `${programName}, ${termName}` : programName;
}

// The first line of the post, shortened, for the subject and the preview.
export function postPreview(body: string, max = 60): string {
  const line = body.split("\n").find((l) => l.trim())?.trim() ?? "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

export type ClassPostEmailInput = {
  programName: string;
  termName: string;
  authorName: string;
  body: string;
  feedUrl: string;
  // Any business but Futprep: its name, and the email is PortPass's plain
  // one rather than Futprep's. Without it, the email is Futprep's.
  businessName?: string;
};

// The plain PortPass email for a business's class update (no server
// imports here: the staff screen's browser code reads this file).
function businessEmail(input: ClassPostEmailInput & { businessName: string }, label: string, paragraphs: string): string {
  const business = escape(input.businessName.trim());
  const who = input.authorName.trim() ? escape(input.authorName.trim()) : business;
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0D1B3D">
    <p style="font-size:12px;font-weight:800;letter-spacing:3px;margin:0 0 18px;color:#0D1B3D">PORTPASS</p>
    <h1 style="font-size:22px;margin:0 0 16px">Update for ${escape(label)}</h1>
    <p style="margin:0 0 14px;color:#647069;font-size:13px">From ${who}, ${business}</p>
    ${paragraphs}
    <p><a href="${escape(input.feedUrl)}" style="color:#2463AE;font-weight:700">See all class updates →</a></p>
    <p style="font-size:13px;color:#647069">You get this because you, or your child, are registered in ${escape(label)} with ${business}. Questions? Ask ${business} directly.</p>
    <p style="color:#647069;font-size:12px;margin-top:32px">PortPass Bahamas Technologies · portpassbahamas.com</p>
  </div>`;
}

// One email per parent, never a shared "To" line: parents don't see each
// other's addresses, which a WhatsApp group shows to everyone.
export function classPostEmail(input: ClassPostEmailInput): { subject: string; html: string } {
  const label = classLabel(input.programName, input.termName);
  const subject = `${input.programName}: ${postPreview(input.body)}`;
  const paragraphs = input.body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px;line-height:1.5">${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  if (input.businessName?.trim()) return { subject, html: businessEmail({ ...input, businessName: input.businessName }, label, paragraphs) };
  const who = input.authorName.trim() ? escape(input.authorName.trim()) : "Futprep";
  const html = futprepEmailShell(`Update for ${label}`, `
      <p style="margin:0 0 14px;color:#647069;font-size:13px">From ${who}</p>
      ${paragraphs}
      ${futprepEmailButton(input.feedUrl, "See all class updates")}
      <p style="font-size:13px;color:#647069">You get this because your child is registered in ${escape(label)}. Questions? Ask your coach at the field, or message Futprep on WhatsApp.</p>
    `);
  return { subject, html };
}
