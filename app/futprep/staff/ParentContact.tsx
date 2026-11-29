"use client";

import { useState } from "react";
import { PARENT_MESSAGE_LABELS, parentMessage, smsHref, whatsappHref, type ParentMessageContext, type ParentMessageKind } from "@/lib/parentMessages";

// "Message parent" beside a parent on the coach's class list and the admin
// registration desk (texting parents, phase 1). Picks a ready-made message,
// lets the staff member edit it, and opens THEIR phone's WhatsApp or
// Messages with it filled in. PortPass sends nothing; they press send.
// Callers key it by registration, so a re-used row never keeps another
// child's text.
export function ParentContact({ phone, context, defaultKind = "reminder" }: { phone: string | null; context: ParentMessageContext; defaultKind?: ParentMessageKind }) {
  const [kind, setKind] = useState<ParentMessageKind>(defaultKind);
  const [text, setText] = useState(() => parentMessage(defaultKind, context));
  const wa = whatsappHref(phone, text);
  const sms = smsHref(phone, text);
  if (!wa || !sms) return null;

  function pick(next: ParentMessageKind) {
    setKind(next);
    setText(parentMessage(next, context));
  }

  return (
    <details className="parent-contact">
      <summary>Message parent</summary>
      <label>
        <span>Message</span>
        <select value={kind} onChange={(event) => pick(event.target.value as ParentMessageKind)}>
          {(Object.keys(PARENT_MESSAGE_LABELS) as ParentMessageKind[]).map((key) => (
            <option key={key} value={key}>{PARENT_MESSAGE_LABELS[key]}</option>
          ))}
        </select>
      </label>
      <label>
        <span>You can change it before sending</span>
        <textarea rows={4} maxLength={600} value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <div className="parent-contact-actions">
        <a className="parent-contact-wa" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a className="parent-contact-sms" href={sms}>Text</a>
      </div>
      <p className="parent-contact-note">Opens your own phone with the message ready. Nothing is sent until you press send. Never add health or medical details.</p>
    </details>
  );
}
