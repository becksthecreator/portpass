import Image from "next/image";
import { isOptimisableSrc } from "@/lib/images";
import "./identity.css";

// Block 1 of 8 -- always renders. Name, category, location, open/closed.
// See claude/PortPass_Site_Architecture.md for the full block system.
//
// layout "overlay" (the default) puts white text over the photo with a
// dark gradient scrim -- works when the photo can carry dark-ish tones.
// layout "split" instead puts the photo and the text side by side, text on
// --paper, so it never sits ON the photo -- for a business whose photo is
// bright throughout (a beach ceremony) where an overlay would fight the
// image instead of reading cleanly.
// The hero photo is the page's largest paint, so it is a real image the
// browser finds in the HTML, preloaded and served as AVIF or WebP at the
// width of the screen (brief 19, part C). It used to be a CSS background:
// the full-size original, found late. A photo on a host next/image isn't
// set up for is still a plain image, fetched first.
function HeroPhoto({ src, sizes }: { src: string; sizes: string }) {
  if (isOptimisableSrc(src)) return <Image className="tpl-identity-img" src={src} alt="" fill priority sizes={sizes} />;
  // eslint-disable-next-line @next/next/no-img-element -- a host next/image is not configured for
  return <img className="tpl-identity-img" src={src} alt="" fetchPriority="high" decoding="async" />;
}

export function IdentityBlock({
  name,
  category,
  location,
  tagline = null,
  heroImageUrl,
  layout = "overlay",
  logoUrl = null,
  brandHeader = false,
  badge: badgeText,
}: {
  name: string;
  category: string | null;
  location: string | null;
  // The business's one line (organizations.one_liner), under the name.
  tagline?: string | null;
  heroImageUrl?: string | null;
  layout?: "overlay" | "split";
  logoUrl?: string | null;
  // With no photo yet: a header in the business's own colour with its logo
  // (brief 18, G2), instead of a plain card. The colours come from the
  // page's theme variables, which keep the text readable.
  brandHeader?: boolean;
  // A line above the name (Futprep: "Term 2 · registration open · starts
  // Sat 9 Jan"). Left out or null, no badge. There is no "Open now":
  // PortPass keeps no opening hours, so it could only ever guess (Bex via
  // HQ, 11 Dec 2026: Tyra's page said "Open now" with no hours set).
  badge?: string | null;
}) {
  const meta = [category, location].filter(Boolean).join(" · ");
  const badge = badgeText ? <span className="tpl-badge">{badgeText}</span> : null;
  const line = tagline?.trim() ? <p className="tpl-identity-tagline">{tagline.trim()}</p> : null;

  if (layout === "split" && heroImageUrl) {
    return (
      <section className="tpl-identity tpl-identity-split">
        <div className="tpl-identity-split-image"><HeroPhoto src={heroImageUrl} sizes="(max-width: 760px) 100vw, 50vw" /></div>
        <div className="tpl-identity-split-text">
          {badge}
          <h1>{name}</h1>
          {line}
          {meta && <p className="tpl-identity-meta">{meta}</p>}
        </div>
      </section>
    );
  }

  if (!heroImageUrl && brandHeader) {
    return (
      <section className="tpl-identity tpl-identity-brand">
        <div className="tpl-identity-inner">
          {/* eslint-disable-next-line @next/next/no-img-element -- a business's own logo, any size or host */}
          {logoUrl && <img className="tpl-identity-logo" src={logoUrl} alt={`${name} logo`} width={96} height={96} decoding="async" />}
          {badge}
          <h1>{name}</h1>
          {line}
          {meta && <p className="tpl-identity-meta">{meta}</p>}
        </div>
      </section>
    );
  }

  return (
    <section className={`tpl-identity${heroImageUrl ? " tpl-identity-photo" : ""}`}>
      {heroImageUrl && <HeroPhoto src={heroImageUrl} sizes="100vw" />}
      <div className="tpl-identity-inner">
        {badge}
        <h1>{name}</h1>
        {line}
        {meta && <p className="tpl-identity-meta">{meta}</p>}
      </div>
    </section>
  );
}
