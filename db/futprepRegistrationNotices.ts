import { sendEmail } from "@/lib/email";
import { platformOwnerEmails } from "@/lib/auth/env";
import { newRegistrationStaffEmail, type NewRegistrationFacts } from "@/lib/futprepRegistrationNotice";
import { SITE_URL } from "@/lib/seo/jsonLd";
import { logMessage } from "./growth";
import { ownerAndAdminEmails } from "./privateSessionNotices";

// Who hears about a new Futprep registration (Bex, 10 Dec 2026): Futprep's
// owners and its admin and CEO logins with an email, as for a private
// session request. While Futprep has none of those, PortPass's founders
// (PLATFORM_OWNER_EMAILS) get it instead, so a registration is never
// unseen. Every send is a line in the Messages log; nothing here ever
// throws into the registration that caused it.

export const TEMPLATE_STAFF_NEW_REGISTRATION = "futprep_registration_new_staff";
export const STAFF_REGISTRATIONS_URL = `${SITE_URL}/futprep/staff/admin`;

export async function newRegistrationRecipients(organizationId: number): Promise<{ to: string[]; fallback: boolean }> {
  const team = await ownerAndAdminEmails(organizationId).catch(() => [] as string[]);
  if (team.length > 0) return { to: team, fallback: false };
  const founders = [...new Set(platformOwnerEmails().map((email) => email.trim().toLowerCase()).filter((email) => email.includes("@")))];
  return { to: founders, fallback: true };
}

export async function notifyStaffOfNewRegistration(organizationId: number, facts: NewRegistrationFacts): Promise<number> {
  try {
    const { to } = await newRegistrationRecipients(organizationId);
    if (to.length === 0) {
      await logMessage({ organizationId, template: TEMPLATE_STAFF_NEW_REGISTRATION, recipient: "(no one on file)", status: "skipped", detail: "No owner, admin or CEO login with an email address, and no PortPass founder address." }).catch(() => {});
      return 0;
    }
    const email = newRegistrationStaffEmail(facts, STAFF_REGISTRATIONS_URL);
    let sent = 0;
    for (const address of to) {
      const outcome = await sendEmail({ to: address, subject: email.subject, html: email.html, log: { template: TEMPLATE_STAFF_NEW_REGISTRATION, organizationId } });
      if (outcome === "sent") sent += 1;
    }
    return sent;
  } catch (error) {
    console.error("futprep registration: staff email", error instanceof Error ? error.message : "");
    return 0;
  }
}
