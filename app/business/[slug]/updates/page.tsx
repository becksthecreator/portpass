import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";
import { ClassFeedManager } from "@/app/futprep/staff/feed/ClassFeedManager";
import "@/app/futprep/staff/coaches.css";
import "@/app/futprep/staff/feed/feed.css";
import { listClassPosts, listFeedClasses } from "@/db/classFeed";
import { requireOrgRole } from "@/lib/auth/guards";
import { nassauToday } from "@/lib/futprepTerms";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Class updates | My business",
  robots: { index: false, follow: false },
};

// Class updates for any business (Dec 2026): the screen Futprep's coaches
// use, for a business's own team. Write to one class at a time; everyone
// registered in it reads it on the business's updates page and gets it by
// email. Owners, admins and staff post; the server checks every class is
// this business's (app/api/business/orgs/[id]/class-posts).
export default async function BusinessClassUpdatesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "futprep") redirect("/futprep/staff/feed");
  const access = await requireOrgRole({ slug }, "org_staff", `/business/${slug}/updates`);
  if (!access.org) notFound();
  const classes = await listFeedClasses(nassauToday(), access.org.id);
  const first = classes.find((c) => c.families > 0) ?? classes[0] ?? null;
  const posts = first ? await listClassPosts(first.programId, first.termId, 30, access.org.id) : [];
  const viewer = { role: access.membership?.role ?? "org_admin", account: `user:${access.session.userId}` };

  return (
    <main className="form-page auth-page theme-night">
      <SiteHeader breadcrumb={[{ label: "My business", href: `/business/${slug}` }, { label: "Class updates", href: `/business/${slug}/updates` }]} />
      <div className="auth-card auth-card-wide">
        <div className="staff-page-intro">
          <div><span className="section-kicker">{access.org.name}</span><h1>Class updates.</h1></div>
          <p>Write to one class at a time: today&rsquo;s link, a change of room, no class this week. Everyone registered in that class gets it by email, one email each, and can read all the updates on your page.</p>
        </div>
        {first ? (
          <ClassFeedManager classes={classes} initialKey={`${first.programId}:${first.termId}`} initialPosts={posts} viewer={viewer} api={`/api/business/orgs/${access.org.id}/class-posts`} />
        ) : (
          <div className="dashboard-empty">
            <h3>No class is running right now.</h3>
            <p>Classes show here once one is set up with a term. <Link href={`/business/${slug}/registrations`}>Add a class in Registrations</Link>.</p>
          </div>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
