import { aboutParagraphs } from "./about";

// The business's own words (organizations.description), as plain text:
// one paragraph per blank line. Renders nothing while there are none.
// (Bex via HQ, 11 Dec 2026: Tyra's description was saved but never shown.)
export function AboutBlock({ name, description }: { name: string; description: string | null }) {
  const paragraphs = aboutParagraphs(description);
  if (paragraphs.length === 0) return null;
  return (
    <section className="tpl-about" aria-labelledby="tpl-about-title">
      <h2 id="tpl-about-title">About {name}</h2>
      {paragraphs.map((text, i) => (
        <p key={i}>{text}</p>
      ))}
    </section>
  );
}
