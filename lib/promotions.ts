// Offers and news from PortPass (Bex, 4 Dec 2026): a person says yes, per
// channel, in an unticked box. Existing contacts are a no. Only the adult
// who fills in a form is ever asked; a child is never a contact for this.
// There is no sending tool yet: this stores the choice, offers a one-click
// unsubscribe, and lets a founder export who said yes to email. Texts are
// not approved, and WhatsApp stays manual, one to one.

export const PROMOTIONS_WORDING = {
  // Raise the version whenever the words people agree to change; each
  // choice records the version it was made under.
  version: 1,
  question: "Send me offers and news from PortPass",
  email: "By email",
  text: "By text or WhatsApp",
} as const;

export type PromotionChannel = "email" | "text";
export type PromotionChoice = { email: boolean; text: boolean };
export type PromotionSource = "signup" | "registration" | "booking" | "account" | "unsubscribe";

export const NO_PROMOTIONS: PromotionChoice = { email: false, text: false };

// The browser sends { email: true, text: false }; anything else is a no.
export function parsePromotionChoice(value: unknown): PromotionChoice {
  if (!value || typeof value !== "object") return { ...NO_PROMOTIONS };
  const choice = value as Record<string, unknown>;
  return { email: choice.email === true, text: choice.text === true };
}

export const PROMOTIONS_SITE = "https://portpassbahamas.com";

export function unsubscribeUrl(token: string, site = PROMOTIONS_SITE): string {
  return `${site}/unsubscribe?t=${encodeURIComponent(token)}`;
}

// What every promotional email carries: a visible link and the headers mail
// apps use for their own one-click Unsubscribe button (RFC 8058). The
// header's POST goes to the API, which needs no sign-in.
export function promotionEmailParts(token: string, site = PROMOTIONS_SITE): { headers: Record<string, string>; footerHtml: string } {
  const page = unsubscribeUrl(token, site);
  const oneClick = `${site}/api/promotions/unsubscribe?t=${encodeURIComponent(token)}`;
  return {
    headers: {
      "List-Unsubscribe": `<${oneClick}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    footerHtml: `<p style="font-size:13px;color:#555">You get this because you asked PortPass for offers and news. <a href="${page}">Unsubscribe</a> in one tap, no sign-in needed.</p>`,
  };
}

// An unsubscribe token: 64 hex characters, as the database makes them.
export function looksLikeUnsubscribeToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}
