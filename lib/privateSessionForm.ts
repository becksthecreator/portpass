// The easy private session form (Bex, 11 Dec 2026): helpers shared by the
// form on /futprep/book and the request API.

// "10:00", "14:30" or "10:00 AM" in; "10:00 AM", "2:30 PM" out. Coaches'
// open times are typed by hand, so anything else is shown as it is.
export function timeLabel(value: string): string {
  const text = value.trim();
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (!match) return text.replace(/\s*(am|pm)$/i, (_, half: string) => ` ${half.toUpperCase()}`);
  const hours = Number(match[1]);
  if (hours > 23) return text;
  return `${hours % 12 === 0 ? 12 : hours % 12}:${match[2]} ${hours < 12 ? "AM" : "PM"}`;
}

const WORDS = ["one", "two", "three", "four", "five"];
export const countWord = (n: number) => WORDS[n - 1] ?? String(n);

// More children on one request: at most three more, a first name and an
// age each. The coach confirms the price for more than one; no price is
// ever worked out for them here.
export const MAX_EXTRA_CHILDREN = 3;
export type ExtraChild = { name: string; age: number };

export function cleanExtraChildren(value: unknown): ExtraChild[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_EXTRA_CHILDREN) return null;
  const children: ExtraChild[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") return null;
    const name = String((row as Record<string, unknown>).name ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
    const age = Number((row as Record<string, unknown>).age);
    if (!name && !(row as Record<string, unknown>).age) continue;
    if (!name || !Number.isInteger(age) || age < 1 || age > 18) return null;
    children.push({ name, age });
  }
  return children;
}

// The line the coach reads in the request's notes: who else is coming.
export function extraChildrenNote(children: readonly ExtraChild[]): string {
  if (children.length === 0) return "";
  const list = children.map((child) => `${child.name} (${child.age})`).join(", ");
  return `Also coming: ${list}. ${children.length + 1} children in all: the coach confirms the price for ${countWord(children.length + 1)}.`;
}
