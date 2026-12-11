// A description split into paragraphs at blank lines; single line breaks
// inside a paragraph become spaces. Empty or whitespace-only gives none.
export function aboutParagraphs(description: string | null | undefined): string[] {
  if (!description) return [];
  return description
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}
