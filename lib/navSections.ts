import { listSections } from "@/db/categories";
import { liveCountsByCategory } from "@/db/organizations";
import { SECTIONS } from "@/lib/sections";
import type { NavSection } from "@/app/_components/SiteNav";

export type NavLink = { label: string; href: string };
export type SectionTile = { slug: string; name: string; href: string; line: string };
export type SectionOption = { slug: string; name: string };

// The header, footer, homepage grid, /business and the public forms all
// read sections from the categories table, so adding or hiding one in the
// admin needs no deploy. The one-line description is marketing copy that
// lives in the compiled list only. Falls back to that list when there is
// no database to ask -- CI's build has no Supabase credentials, and a
// transient hiccup should never blank the nav.
export async function getSectionTiles(): Promise<SectionTile[]> {
  const lineFor = (slug: string) => SECTIONS.find((s) => s.slug === slug)?.line ?? "";
  try {
    const sections = await listSections();
    if (sections.length) return sections.map((s) => ({ slug: s.slug, name: s.name, href: `/${s.slug}`, line: lineFor(s.slug) }));
  } catch {
    // fall through
  }
  return SECTIONS.map((s) => ({ slug: s.slug, name: s.name, href: s.href, line: s.line }));
}

export async function getNavSections(): Promise<NavLink[]> {
  return (await getSectionTiles()).map((s) => ({ label: s.name, href: s.href }));
}

export async function getSectionOptions(): Promise<SectionOption[]> {
  return (await getSectionTiles()).map((s) => ({ slug: s.slug, name: s.name }));
}

// The full tree the header's dropdowns and Browse sheet render: sections,
// their subsections, and how many businesses are live in each. Counts are
// null (no tag shown) when the count query fails, rather than a misleading
// "Soon" everywhere. Only what has a live business is listed (Dec 2026): a
// section or subsection with none is left out, so the menu never links a
// page with nothing to book. Unknown counts (null) keep the entry.
export async function getNavTree(): Promise<NavSection[]> {
  return onlyLive(await fullNavTree());
}

export function onlyLive(tree: NavSection[]): NavSection[] {
  return tree
    .filter((section) => section.live !== 0)
    .map((section) => ({ ...section, subsections: section.subsections.filter((sub) => sub.live !== 0) }));
}

// Every section the founders show (Admin -> Sections), live business or
// not. Search uses it to decide which businesses it may list: a business
// that has just gone live must be findable before the live counts refresh.
export async function fullNavTree(): Promise<NavSection[]> {
  let live: Map<string, number> | null = null;
  try {
    live = await liveCountsByCategory();
  } catch {
    live = null;
  }
  const count = (slug: string) => (live ? (live.get(slug) ?? 0) : null);
  try {
    const sections = await listSections();
    if (sections.length) {
      return sections.map((s) => ({
        slug: s.slug,
        name: s.name,
        href: `/${s.slug}`,
        live: count(s.slug),
        subsections: s.subcategories.map((c) => ({ slug: c.slug, name: c.name, href: `/${s.slug}/${c.slug}`, live: count(c.slug) })),
      }));
    }
  } catch {
    // fall through
  }
  return SECTIONS.map((s) => ({
    slug: s.slug,
    name: s.name,
    href: s.href,
    live: count(s.slug),
    subsections: s.subsections.map((c) => ({ slug: c.slug, name: c.name, href: `${s.href}/${c.slug}`, live: count(c.slug) })),
  }));
}
