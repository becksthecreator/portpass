import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import "@/app/futprep/feed/feed.css";
import { getBusinessBySlug } from "@/db/business";
import { listParentFeed } from "@/db/classFeed";
import { getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Class updates | PortPass",
  robots: { index: false, follow: false },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Nassau" });

// A business's class updates, readers' side (Dec 2026): a student or parent
// signs in with the email they registered with (a code sent to it, or
// Google) and sees the updates for their classes with this business only.
// Futprep's parents have their own page, /futprep/feed.
export default async function BusinessUpdatesPage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params;
  if (slug === "futprep") redirect("/futprep/feed");
  const business = await getBusinessBySlug(slug).catch(() => null);
  if (!business || business.primaryCategory !== category) notFound();
  const here = `/${category}/${slug}/updates`;
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(here)}`);
  const feed = await listParentFeed(session.email ?? null, 50, business.id);

  return (
    <main className="form-page auth-page parent-feed">
      <SiteHeader breadcrumb={[{ label: business.name, href: `/${category}/${slug}` }, { label: "Class updates", href: here }]} />
      <section className="my-status-intro">
        <div className="eyebrow"><span className="eyebrow-dot" />{business.name} · Class updates</div>
        <h1>From {business.name}.</h1>
        {feed.classes.length > 0 && <p>{feed.classes.map((c) => `${c.children.join(" and ")} in ${c.programName}`).join("; ")}.</p>}
      </section>

      {feed.classes.length === 0 ? (
        <section className="parent-feed-empty">
          <h2>No {business.name} class found for {session.email}.</h2>
          <p>Updates show here for the email address the registration was made with, once the place is confirmed. If you used a different one, sign in with that address instead.</p>
          <p><Link className="primary-button" href={`/${category}/${slug}`}>See {business.name}</Link></p>
        </section>
      ) : feed.posts.length === 0 ? (
        <section className="parent-feed-empty">
          <h2>No updates yet.</h2>
          <p>When {business.name} posts to your class, it shows here and we email it to you.</p>
        </section>
      ) : (
        <ol className="parent-feed-list">
          {feed.posts.map((p) => (
            <li key={p.id}>
              <div className="parent-feed-meta">
                <strong>{p.classLabel}</strong>
                <span>{when(p.createdAt)}{p.authorName ? ` · ${p.authorName}` : ""}</span>
              </div>
              <p>{p.body}</p>
            </li>
          ))}
        </ol>
      )}
      <SiteFooter />
    </main>
  );
}
