"use client";

import { PROMOTIONS_WORDING, type PromotionChoice } from "@/lib/promotions";

// "Send me offers and news from PortPass", unticked, with a separate box
// per channel. Only on the adult's part of a form: sign-up, the parent or
// adult on a registration, and the person asking to book.
export function PromotionChoiceFields({ value, onChange, phoneHint = true }: { value: PromotionChoice; onChange: (next: PromotionChoice) => void; phoneHint?: boolean }) {
  return (
    <fieldset className="promo-choice">
      <legend>{PROMOTIONS_WORDING.question}</legend>
      <label>
        <input type="checkbox" checked={value.email} onChange={(e) => onChange({ ...value, email: e.target.checked })} />
        <span>{PROMOTIONS_WORDING.email}</span>
      </label>
      <label>
        <input type="checkbox" checked={value.text} onChange={(e) => onChange({ ...value, text: e.target.checked })} />
        <span>{PROMOTIONS_WORDING.text}</span>
      </label>
      <small>
        Optional. You can stop any time on My account, or with the link in each email.
        {phoneHint ? " Texts go to the phone number above." : ""} <a href="/privacy#offers" target="_blank" rel="noopener">How we use this</a>.
      </small>
    </fieldset>
  );
}
