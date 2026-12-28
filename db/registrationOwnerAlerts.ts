import { sendEmail } from "@/lib/email";
import { ownerRegistrationAlertEmail } from "@/lib/registrations/ownerAlert";
import { listOwnerEmails } from "./business";
import { logMessage } from "./growth";
import { getSupabaseAdmin } from "./supabase";

// Who hears about a registration made through a business's own form
// (POST /api/registrations; HQ for Bex, 28 Dec 2026): the business's owner
// logins, at their sign-in email. A business nobody has claimed yet has no
// owner, so nothing is sent (a line in the Messages log says so). Every
// send is logged by sendEmail. Nothing here ever throws into the
// registration that caused it. Futprep's own alert is
// db/futprepRegistrationNotices.ts and is not this.

export const TEMPLATE_OWNER_NEW_REGISTRATION = "registration_new_owner";

export type OwnerAlertInput = {
  organizationId: number;
  slug: string;
  businessName: string;
  className: string;
  registrationStatus: string;
  referenceCode: string;
  // The site the registration was made on, e.g. https://portpassbahamas.com.
  origin: string;
};

// The registration's id, for the link. createFutprepRegistration doesn't
// return it (Futprep's response shares that shape), so it is read by the
// reference, which is unique.
async function registrationId(organizationId: number, referenceCode: string): Promise<number | null> {
  const { data } = await getSupabaseAdmin().from("registrations").select("id").eq("organization_id", organizationId).eq("reference_code", referenceCode).maybeSingle();
  return data?.id ? Number(data.id) : null;
}

export async function notifyOwnersOfRegistration(input: OwnerAlertInput): Promise<number> {
  try {
    const owners = [...new Set((await listOwnerEmails(input.organizationId)).map((email) => email.trim().toLowerCase()).filter((email) => email.includes("@")))];
    if (owners.length === 0) {
      await logMessage({ organizationId: input.organizationId, template: TEMPLATE_OWNER_NEW_REGISTRATION, recipient: "(no owner on file)", status: "skipped", detail: "The business has no owner login yet." }).catch(() => {});
      return 0;
    }
    const id = await registrationId(input.organizationId, input.referenceCode);
    const base = `${input.origin.replace(/\/$/, "")}/business/${encodeURIComponent(input.slug)}/registrations`;
    const email = ownerRegistrationAlertEmail({
      businessName: input.businessName,
      className: input.className,
      registrationStatus: input.registrationStatus,
      referenceCode: input.referenceCode,
      registrationUrl: id ? `${base}/${id}` : base,
    });
    let sent = 0;
    for (const to of owners) {
      const outcome = await sendEmail({ to, subject: email.subject, html: email.html, log: { template: TEMPLATE_OWNER_NEW_REGISTRATION, organizationId: input.organizationId } }).catch(() => "failed" as const);
      if (outcome === "sent") sent += 1;
    }
    return sent;
  } catch (error) {
    console.error("registration: owner email", error instanceof Error ? error.message.slice(0, 80) : "");
    return 0;
  }
}
