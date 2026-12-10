import { listFutprepOffers } from "./registrations";
import type { FutprepTermPrice } from "@/lib/futprepTermPrices";

// Futprep's open public terms, as /futprep/register offers them
// (lib/futprepTermPrices.ts says why). A failed read gives none, and the
// pages fall back to the class offerings' own prices.
export async function futprepTermPrices(): Promise<FutprepTermPrice[]> {
  const offers = await listFutprepOffers({ publicOnly: true }).catch((error) => {
    console.error("futprep term prices: could not read the open terms", error);
    return [];
  });
  return offers
    .filter((offer) => offer.programType === "term")
    .map((offer) => ({ slug: offer.slug, termName: offer.termName, termStartDate: offer.termStartDate, termEndDate: offer.termEndDate, weeklyFeeCents: offer.weeklyFeeCents, termFeeCents: offer.termFeeCents }));
}
