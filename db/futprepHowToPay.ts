import "server-only";
import type { QuickHowToPay } from "@/lib/quickRegistration";
import { futprepOrganization } from "./growth";
import { getPaymentSettings } from "./paymentRequests";

// How parents pay Futprep (brief 17 settings), for the register page's Done
// screen and the "registration received" email, so both say the same thing:
// the bank and account name, the last four digits of the account, the
// business's own transfer instructions, and the cash note. No settings yet
// means the parent is told to ask for the details. Cash and bank transfer
// only: nothing here takes a card.
export type FutprepPayMethod = "bank_transfer" | "cash";

export async function loadFutprepHowToPay(): Promise<{ howToPay: QuickHowToPay | null; methods: FutprepPayMethod[] }> {
  const fallback: FutprepPayMethod[] = ["bank_transfer", "cash"];
  try {
    const organization = await futprepOrganization();
    const settings = organization ? await getPaymentSettings(organization.id) : null;
    if (!settings) return { howToPay: null, methods: fallback };
    const methods = (settings.acceptedMethods ?? []).filter((m): m is FutprepPayMethod => m === "bank_transfer" || m === "cash");
    return {
      howToPay: { bankName: settings.bankName, accountName: settings.accountName, accountNumberLast4: settings.accountNumberLast4, transferInstructions: settings.transferInstructions, cashNote: settings.cashNote },
      methods: methods.length > 0 ? methods : fallback,
    };
  } catch {
    return { howToPay: null, methods: fallback };
  }
}
