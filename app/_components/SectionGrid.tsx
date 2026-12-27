import Link from "next/link";
import { getIndustryNav, getSectionTiles } from "@/lib/navSections";
import { industryBySlug } from "@/lib/industries";
import { SECTIONS } from "@/lib/sections";
import { Reveal } from "./motion/Reveal";
import { CARD, SharedElement } from "./motion/PageTransition";

// "Where do you want to go?" (brief 18, A1): the sections with something
// to book as full cards, and every section that isn't open yet in one
// "Coming next" row with a single "Tell us what you need" link. Sections
// come from the categories table (same fail-soft fallback as the nav); a
// section moves up to a card on its own when its first business goes live.
export function SectionIcon({ slug }: { slug: string }) {
  const common = { width: 28, height: 28, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (slug) {
    case "sports-fitness":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3c2.5 2.6 2.5 15.4 0 18M3.4 9.5c4.6 1.6 12.6 1.6 17.2 0M3.4 14.5c4.6-1.6 12.6-1.6 17.2 0" />
        </svg>
      );
    case "weddings":
      return (
        <svg {...common}>
          <circle cx="9" cy="13" r="5.5" />
          <circle cx="15" cy="13" r="5.5" />
          <path d="M12 4.5l1.5 2.5h-3z" />
        </svg>
      );
    case "venues":
      return (
        <svg {...common}>
          <path d="M3 21h18M5 21V8l7-4 7 4v13" />
          <path d="M9 21v-6h6v6M9 11h.01M15 11h.01" />
        </svg>
      );
    case "tours":
      return (
        <svg {...common}>
          <path d="M3 17c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0" />
          <path d="M5 14l1.5-4h11L19 14M12 4v6M12 4l5 6" />
        </svg>
      );
    case "entertainment":
      return (
        <svg {...common}>
          <path d="M9 18V6l10-2v12" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="16.5" cy="16" r="2.5" />
        </svg>
      );
    case "services":
      return (
        <svg {...common}>
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      );
    case "shop":
      return (
        <svg {...common}>
          <path d="M5 8h14l-1 12H6z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" />
        </svg>
      );
    case "financial-services":
      return (
        <svg {...common}>
          <path d="M3 10h18L12 4z" />
          <path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18" />
        </svg>
      );
    case "real-estate-construction":
      return (
        <svg {...common}>
          <path d="M3 11l9-7 9 7" />
          <path d="M5 10v10h14V10M10 20v-6h4v6" />
        </svg>
      );
    case "food-drink":
      return (
        <svg {...common}>
          <path d="M5 8h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" />
          <path d="M16 9h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M11 3.5v2M4 20h13" />
        </svg>
      );
    case "health-medical":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case "beauty-wellness":
      return (
        <svg {...common}>
          <path d="M11 3l1.8 4.6L17.4 9l-4.6 1.4L11 15l-1.8-4.6L4.6 9l4.6-1.4z" />
          <path d="M18 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
        </svg>
      );
    case "education":
    case "education-tutoring":
      return (
        <svg {...common}>
          <path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z" />
          <path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z" />
        </svg>
      );
    case "marine-fishing-agriculture":
      return (
        <svg {...common}>
          <path d="M2.5 12c3.5-4.5 9.5-5 13.5 0-4 5-10 4.5-13.5 0z" />
          <path d="M16 12l5-3.5v7zM7.5 11.5h.01" />
        </svg>
      );
    case "transport-logistics":
      return (
        <svg {...common}>
          <path d="M2.5 6.5h11v9.5h-11zM13.5 9.5h4l3 3.5v3h-7" />
          <circle cx="6.5" cy="18" r="2" /><circle cx="17" cy="18" r="2" />
        </svg>
      );
    case "legal-professional":
      return (
        <svg {...common}>
          <path d="M4 8h16v11H4z" />
          <path d="M9 8V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 13h16" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M15.5 8.5l-2 5-5 2 2-5z" />
        </svg>
      );
  }
}

export async function SectionGrid({ liveSlugs }: { liveSlugs: Set<string> }) {
  const tiles = await getSectionTiles();
  // No counts at all (a database hiccup): every section as a plain card,
  // rather than calling the whole site "coming next".
  const known = liveSlugs.size > 0;
  const live = known ? tiles.filter((tile) => liveSlugs.has(tile.slug)) : tiles;
  const next = known ? tiles.filter((tile) => !liveSlugs.has(tile.slug)) : [];
  return (
    <>
      <Reveal className={`home-sections-grid${known ? " home-sections-live" : ""}`} variant="rise" stagger>
        {live.map((tile) => (
          <div className="home-section-slot" key={tile.slug}><Link className={`home-section-card${known ? " is-live" : ""}`} href={tile.href} transitionTypes={CARD}>
            {/* Brief 22 (M4): the icon and the title morph into the section page's. */}
            <SharedElement name={`section-icon-${tile.slug}`}><SectionIcon slug={tile.slug} /></SharedElement>
            {known && <span className="home-section-chip is-live">Open now</span>}
            <SharedElement name={`section-title-${tile.slug}`}><h3>{tile.name}</h3></SharedElement>
            {tile.line && <p>{tile.line}</p>}
            <b>Browse →</b>
          </Link></div>
        ))}
      </Reveal>
      {next.length > 0 && (
        <p className="home-coming-next">
          <b>Coming next:</b>{" "}
          {next.map((tile, index) => (
            <span key={tile.slug}>{index > 0 ? " · " : ""}<Link href={tile.href}>{tile.name}</Link></span>
          ))}
          <Link className="home-coming-next-ask" href="/tell-us">Tell us what you need →</Link>
        </p>
      )}
    </>
  );
}

// "Where do you want to go?" (Adon's fix 2, 8 Dec 2026): all 16 industries
// as cards, the ones with a live business first with "Open now". The rest
// carry no tag (never "0 open") and open their "Be the first" page.
// First move (Bex, 11 Dec 2026): those are marked "Coming soon" and muted.
// Every industry has its own page, so each card still opens. When the live
// counts can't be read (live is null), no card is called "Coming soon".
export async function IndustryGrid() {
  const industries = await getIndustryNav();
  const ordered = [...industries.filter((industry) => industry.live !== 0), ...industries.filter((industry) => industry.live === 0)];
  return (
    <>
      <Reveal className="home-sections-grid home-industries-grid" variant="rise" stagger>
        {ordered.map((industry) => {
          const known = industryBySlug(industry.slug);
          const icon = known?.section ?? industry.slug;
          const live = industry.live !== 0;
          const soon = industry.live === 0;
          return (
            <div className="home-section-slot" key={industry.slug}><Link className={`home-section-card${live ? " is-live" : ""}${soon ? " is-soon" : ""}`} href={industry.href} transitionTypes={CARD}>
              <SharedElement name={`section-icon-${icon}`}><SectionIcon slug={icon} /></SharedElement>
              {live && <span className="home-section-chip is-live">Open now</span>}
              {soon && <span className="home-section-chip is-soon">Coming soon</span>}
              <SharedElement name={`section-title-${icon}`}><h3>{industry.name}</h3></SharedElement>
              {known?.helper && <p>{known.helper}</p>}
              <b>{live ? "Browse" : "Take a look"} <span aria-hidden="true">→</span></b>
            </Link></div>
          );
        })}
      </Reveal>
      <p className="home-coming-next">
        <Link className="home-coming-next-ask" href="/industries#not-listed">Your industry isn&rsquo;t listed? Tell us →</Link>
      </p>
    </>
  );
}
