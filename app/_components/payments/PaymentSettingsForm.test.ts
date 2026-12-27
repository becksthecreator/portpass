import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));

import type { PaymentSettings } from "@/db/paymentRequests";
import { PaymentSettingsForm } from "./PaymentSettingsForm";

function render(acceptedMethods: string[]) {
  const initial = { acceptedMethods, referencePrefix: "TST", bankName: "", accountName: "", accountNumberLast4: null, transferInstructions: "", cashNote: "", kanooHandleOrPhone: "" } as unknown as PaymentSettings;
  return renderToStaticMarkup(createElement(PaymentSettingsForm, { apiBase: "/api/payments/orgs/1", initial, suggestedPrefix: "TST", canEdit: true }));
}

const labels = (html: string) => Array.from(html.matchAll(/<label class="preq-method[^"]*"><input[^>]*\/><span><b>([^<]+)<\/b>/g), (m) => m[1]);

describe("how customers pay (Get paid)", () => {
  it("puts bank transfer first and 'Pay in person' last, after the card that isn't available", () => {
    expect(labels(render([]))).toEqual(["Bank transfer", "Card", "Pay in person"]);
  });

  it("never calls it Cash, and never says cards work", () => {
    const html = render(["cash"]);
    expect(html).not.toMatch(/>Cash</);
    expect(html).toContain("<legend>Pay in person</legend>");
    expect(html).toContain("Not available yet");
  });
});
