import { escapeHtml } from "./email";
import { futprepEmailButton, futprepEmailShell } from "./futprepEmail";
import { firstName } from "./privateSessionEmails";

// The email Futprep's desk gets for each new registration (Bex, 10 Dec
// 2026), the pure part. Only what staff need to find it: the child's first
// name, the programme, the term, the reference and a link to the staff
// list. Never a health, allergy, medication or emergency field, a birthday
// or a parent's contact details: those stay behind the staff sign-in.

export type NewRegistrationFacts = {
  childName: string;
  programName: string;
  termName: string;
  referenceCode: string;
  registrationStatus: string;
};

const KIND: Record<string, string> = { pending: "New registration", waitlisted: "New waitlist place", trial: "New free taster" };

export function newRegistrationStaffEmail(f: NewRegistrationFacts, staffUrl: string): { subject: string; html: string } {
  const kind = KIND[f.registrationStatus] ?? "New registration";
  const child = firstName(f.childName);
  const subject = `${kind} · ${f.referenceCode} · ${f.programName} · ${f.termName}`;
  const row = (label: string, value: string) => `<tr><td style="padding:6px 0;color:#647069">${label}</td><td style="padding:6px 0;text-align:right">${value}</td></tr>`;
  const html = futprepEmailShell(kind, `
      <p>A parent has registered <strong>${escapeHtml(child)}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0">
        ${row("Reference", `<strong>${escapeHtml(f.referenceCode)}</strong>`)}
        ${row("Programme", escapeHtml(f.programName))}
        ${row("Term", escapeHtml(f.termName))}
      </table>
      ${futprepEmailButton(staffUrl, "Open registrations in the staff area →")}
      <p style="color:#647069;font-size:13px">The parent's details and payment are in the staff area, not in this email.</p>
    `);
  return { subject, html };
}
