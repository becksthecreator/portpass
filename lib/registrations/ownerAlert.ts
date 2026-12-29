import { escapeHtml } from "@/lib/email";

// The email a business's owner gets when someone registers through the
// business's own form (HQ for Bex, 28 Dec 2026: Tyra has to know a
// registration came in, because the parent's email says she will confirm
// the place and send how to pay). The pure part.
//
// Only what the owner needs to find it: the business, the class, a place
// or the waitlist, the reference and a link to the registration. Never a
// child's name, a date of birth, a health, allergy, medication, emergency
// or pickup detail, or the parent's phone or email: those stay behind the
// owner's sign-in. The input type holds nothing else, so nothing else can
// be put in.

export type OwnerAlertFacts = {
  businessName: string;
  className: string;
  // "pending" (a place) or "waitlist".
  registrationStatus: string;
  referenceCode: string;
  // /business/<slug>/registrations/<id> on this site.
  registrationUrl: string;
};

export function isWaitlist(status: string): boolean {
  return status === "waitlist";
}

export function ownerRegistrationAlertEmail(f: OwnerAlertFacts): { subject: string; html: string } {
  const waitlist = isWaitlist(f.registrationStatus);
  const kind = waitlist ? "New waitlist place" : "New registration";
  const subject = `${f.businessName}: ${kind.toLowerCase()} · ${f.className} · ${f.referenceCode}`;
  const row = (label: string, value: string) => `<tr><td style="padding:6px 0;color:#566174">${label}</td><td style="padding:6px 0;text-align:right">${value}</td></tr>`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0D1B3D">
    <div style="background:#0D1B3D;color:#FFFFFF;padding:18px 20px;font-size:18px;font-weight:800">${escapeHtml(f.businessName)}</div>
    <div style="padding:20px 4px 0">
      <h1 style="font-size:22px;margin:0 0 16px">${kind}</h1>
      <p>${waitlist ? "Someone has joined the waitlist for" : "Someone has registered for"} <strong>${escapeHtml(f.className)}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:15px">
        ${row("Class", escapeHtml(f.className))}
        ${row("Status", waitlist ? "Waitlist" : "A place, waiting for you to confirm")}
        ${row("Reference", `<strong>${escapeHtml(f.referenceCode)}</strong>`)}
      </table>
      <p>${waitlist ? "No place is held yet. You can offer one from the registration when a seat opens." : "Confirm the place and send how to pay. Payment goes to you directly."}</p>
      <p><a href="${escapeHtml(f.registrationUrl)}" style="display:inline-block;background:#D7263D;color:#FFFFFF;font-weight:700;padding:12px 18px;border-radius:999px;text-decoration:none">Open the registration →</a></p>
      <p style="color:#566174;font-size:13px">The details are in your PortPass account, not in this email. Sign in to see them.</p>
      <p style="color:#566174;font-size:12px;margin-top:32px">Sent by PortPass to the owner of ${escapeHtml(f.businessName)}.</p>
    </div>
  </div>`;
  return { subject, html };
}
