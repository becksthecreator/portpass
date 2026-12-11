// /{section}/{slug}: which section the path is under, and whether the slug
// is one of its subsections (Education & Tutoring goes in hidden, 10 Dec
// 2026). A hidden section has no section or subsection pages of its own,
// but it is still returned, so a live business filed under it keeps its own
// page. A hidden subsection of a shown section has no page either.
export type PathCategory = { slug: string; isVisible: boolean };
export type PathSection<C extends PathCategory = PathCategory> = C & { subcategories: C[] };

export function sectionForPath<S extends PathSection>(sections: S[], category: string, slug: string): { section: S; subcategory: S["subcategories"][number] | null } | null {
  const section = sections.find((s) => s.slug === category);
  if (!section) return null;
  const subcategory = section.isVisible ? (section.subcategories.find((c) => c.slug === slug && c.isVisible) ?? null) : null;
  return { section, subcategory };
}
