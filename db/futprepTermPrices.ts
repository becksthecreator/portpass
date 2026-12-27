import { listFutprepOffers, type FutprepAvailability } from "./registrations";
import type { FutprepTermPrice } from "@/lib/futprepTermPrices";

// Futprep's open public terms, as /futprep/register offers them
// (lib/futprepTermPrices.ts says why). A failed read gives none, and the
// pages fall back to the class offerings' own prices.
export async function futprepTermPrices(): Promise<FutprepTermPrice[]> {
  return termPricesOf(await futprepOpenProgrammes());
}

// Futprep's public programmes with a term open now, one row per open term
// (lib/futprepProgrammeCards.ts makes its class cards from them).
export async function futprepOpenProgrammes(): Promise<FutprepAvailability[]> {
  return listFutprepOffers({ publicOnly: true }).catch((error) => {
    console.error("futprep term prices: could not read the open terms", error);
    return [];
  });
}

export function termPricesOf(offers: FutprepAvailability[]): FutprepTermPrice[] {
  return offers
    .filter((offer) => offer.programType === "term")
    .map((offer) => ({ slug: offer.slug, termName: offer.termName, termStartDate: offer.termStartDate, termEndDate: offer.termEndDate, weeklyFeeCents: offer.weeklyFeeCents, termFeeCents: offer.termFeeCents }));
}
