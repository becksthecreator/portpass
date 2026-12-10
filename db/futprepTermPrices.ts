import { listFutprepOffers } from "./registrations";
import type { FutprepTermPrice } from "@/lib/futprepTermPrices";

// A business's open public terms (Futprep's when no id is given), as its
// registration form offers them (lib/futprepTermPrices.ts says why). A
// failed read gives none, and the pages fall back to the class offerings'
// own prices.
export async function futprepTermPrices(organizationId?: number): Promise<FutprepTermPrice[]> {
  const offers = await listFutprepOffers({ publicOnly: true, organizationId }).catch((error) => {
    console.error("futprep term prices: could not read the open terms", error);
    return [];
  });
  return offers
    .filter((offer) => offer.programType === "term")
    .map((offer) => ({ slug: offer.slug, termName: offer.termName, termStartDate: offer.termStartDate, termEndDate: offer.termEndDate, weeklyFeeCents: offer.weeklyFeeCents, termFeeCents: offer.termFeeCents }));
}
