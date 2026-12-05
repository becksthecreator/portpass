import "server-only";
import { emailYesIsConfirmed, findPromotionContact } from "@/db/promotions";
import { portpassFrom, sendEmail, type EmailOutcome } from "@/lib/email";
import { promotionEmailParts } from "@/lib/promotions";

// The only way an offers-and-news email may go out. It refuses anyone who
// hasn't said a confirmed yes to email (sign-up or My account), and every one it sends carries the one-click
// Unsubscribe link and the List-Unsubscribe headers. There is no sending
// tool yet (Bex, 4 Dec 2026): this is here so the first one can't skip the
// rules. One person at a time; nothing here sends in bulk.
export async function sendPromotionEmail(input: { to: string; subject: string; html: string }): Promise<EmailOutcome | "not_opted_in"> {
  const contact = await findPromotionContact({ email: input.to });
  if (!contact?.emailOptIn || !contact.email) return "not_opted_in";
  if (!(await emailYesIsConfirmed(contact.id))) return "not_opted_in";
  const parts = promotionEmailParts(contact.unsubscribeToken);
  return sendEmail({
    to: contact.email,
    subject: input.subject,
    html: `${input.html}${parts.footerHtml}`,
    from: portpassFrom(),
    headers: parts.headers,
    log: { template: "portpass_promotion" },
  });
}
