import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { withPhotoConsent, type OrganizationListing } from "@/db/organizations";

// The children's-photo rule: where a business's photos may show children,
// only consent-confirmed photos reach the page -- the hero, the gallery and
// (10 Dec 2026) each class card's own photo.
const ok = "https://example.com/confirmed.jpg";
const notYet = "https://example.com/unconfirmed.jpg";

function listing(required: boolean): OrganizationListing {
  return {
    organization: { heroImageUrl: notYet, photoConsentRequired: required } as OrganizationListing["organization"],
    offerings: [{ slug: "a", imageUrl: ok }, { slug: "b", imageUrl: notYet }, { slug: "c", imageUrl: null }] as OrganizationListing["offerings"],
    images: [{ id: 1, url: ok, alt: null, consentConfirmed: true }, { id: 2, url: notYet, alt: null, consentConfirmed: false }],
    faqs: [],
  };
}

describe("withPhotoConsent", () => {
  it("keeps only consent-confirmed photos in the hero, the gallery and the class cards", () => {
    const gated = withPhotoConsent(listing(true));
    expect(gated.organization.heroImageUrl).toBe(ok);
    expect(gated.images.map((image) => image.url)).toEqual([ok]);
    expect(gated.offerings.map((offering) => offering.imageUrl)).toEqual([ok, null, null]);
  });

  it("leaves a business whose photos can't show children as it is", () => {
    const plain = listing(false);
    expect(withPhotoConsent(plain)).toBe(plain);
  });
});
