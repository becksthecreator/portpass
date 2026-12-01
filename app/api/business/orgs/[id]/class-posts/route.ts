import { NextResponse } from "next/server";
import { getBusinessBySlug } from "@/db/business";
import { classRecipients, createClassPost, emailedPostsLastHour, findFeedClass, listClassPosts, recordEmailed, removeClassPost } from "@/db/classFeed";
import { demoOrganizationIdOrNull } from "@/db/demo";
import { futprepOrganizationId } from "@/db/programs";
import { afterResponse } from "@/lib/afterResponse";
import { bodyOf, readJson } from "@/lib/api/body";
import { requireOrgRoleApi } from "@/lib/auth/guards";
import { checkPostBody, classPostEmail, EMAILED_POSTS_PER_CLASS_PER_HOUR } from "@/lib/classFeed";
import { sendEmail } from "@/lib/email";
import { absoluteUrl } from "@/lib/seo/jsonLd";

// Class updates for any business (Dec 2026): the same feed Futprep's
// coaches use (db/classFeed.ts), posted from My business -> Class updates.
// The business comes from the path and the signed-in person's membership
// (or the PortPass platform door, with its second step), never from the
// body, and every read and write is scoped to it, so a post can never
// land on, or be read from, another business's class. Futprep keeps its
// own route (/api/futprep/staff/class-posts) behind its PIN logins.

type Ctx = { params: Promise<{ id: string }> };

const denied = () => NextResponse.json({ error: "Not found." }, { status: 404 });
const num = (value: unknown) => (typeof value === "number" ? value : Number(value));

// Who is posting: any team member of the business (owner, admin or staff).
// The author is the signed-in account, and the name is their profile's.
async function poster(ctx: Ctx) {
  const { id } = await ctx.params;
  const orgId = Number(id);
  if (!Number.isInteger(orgId) || orgId <= 0) return { ok: false as const, response: denied() };
  const auth = await requireOrgRoleApi(orgId, "org_staff");
  if (!auth.ok) return auth;
  // Futprep's updates go through its own staff area and PIN logins.
  if (orgId === (await futprepOrganizationId())) return { ok: false as const, response: denied() };
  const role = auth.membership?.role ?? "org_admin"; // the platform door acts as an admin here
  const name = auth.session.profile?.fullName?.trim() || "";
  return { ok: true as const, orgId, org: auth.org, account: `user:${auth.session.userId}`, role, name };
}

export async function GET(request: Request, ctx: Ctx) {
  const who = await poster(ctx);
  if (!who.ok) return who.response;
  const url = new URL(request.url);
  const programId = num(url.searchParams.get("programId"));
  const termId = num(url.searchParams.get("termId"));
  if (!(await findFeedClass(programId, termId, who.orgId))) return NextResponse.json({ error: "Pick a class." }, { status: 400 });
  return NextResponse.json({ posts: await listClassPosts(programId, termId, 30, who.orgId) });
}

// Resend takes about two requests a second on this plan: a short pause
// between families keeps a class of 40 well inside it.
const PAUSE_MS = 600;
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

export async function POST(request: Request, ctx: Ctx) {
  const who = await poster(ctx);
  if (!who.ok) return who.response;
  // A suspended business posts nothing to its families (Security & QA on
  // #322).
  if (who.org.status === "suspended") return NextResponse.json({ error: "This business is suspended, so it can't post class updates." }, { status: 403 });
  const read = await readJson(request, bodyOf(["programId", "termId", "body", "notify"]));
  if (!read.ok) return read.response;
  const { programId, termId } = read.value;
  // The demo business posts, but never emails anyone (rule 4): "Demo:
  // nothing was sent".
  const demo = who.orgId === (await demoOrganizationIdOrNull());
  const notify = demo ? false : read.value.notify;

  const checked = checkPostBody(read.value.body);
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
  const found = await findFeedClass(num(programId), num(termId), who.orgId);
  if (!found) return NextResponse.json({ error: "Pick a class." }, { status: 400 });

  // The same cap as Futprep's: at most EMAILED_POSTS_PER_CLASS_PER_HOUR
  // emailed updates to one class an hour.
  const emailing = notify !== false;
  if (emailing && (await emailedPostsLastHour(num(programId), num(termId), new Date(), who.orgId)) >= EMAILED_POSTS_PER_CLASS_PER_HOUR) {
    return NextResponse.json({ error: `This class has had ${EMAILED_POSTS_PER_CLASS_PER_HOUR} emailed updates in the last hour. Post it without email, or try again later.` }, { status: 429 });
  }

  let post;
  try {
    post = await createClassPost({ programId: num(programId), termId: num(termId), body: checked.body, authorAccount: who.account, authorName: who.name, notify: emailing, organizationId: who.orgId });
  } catch (error) {
    console.error("business class post error", error instanceof Error ? error.message : "");
    return NextResponse.json({ error: "Could not post the update. Try again." }, { status: 500 });
  }

  const recipients = emailing ? await classRecipients(post.programId, post.termId, who.orgId) : [];
  if (recipients.length) {
    const business = who.org.slug ? await getBusinessBySlug(who.org.slug).catch(() => null) : null;
    const feedPath = business?.slug && business.primaryCategory ? `/${business.primaryCategory}/${business.slug}/updates` : "/account";
    const { subject, html } = classPostEmail({
      programName: found.programName,
      termName: found.termName,
      authorName: who.name,
      body: post.body,
      feedUrl: absoluteUrl(feedPath),
      businessName: who.org.name,
    });
    afterResponse(async () => {
      let sent = 0;
      for (const [index, to] of recipients.entries()) {
        if (index) await pause();
        const outcome = await sendEmail({ to, subject, html, log: { template: "class_post", organizationId: found.organizationId } });
        if (outcome === "sent") sent += 1;
      }
      await recordEmailed(post.id, sent);
    });
  }

  return NextResponse.json({ post, emailing: recipients.length, ...(demo ? { demo: true } : {}) });
}

export async function DELETE(request: Request, ctx: Ctx) {
  const who = await poster(ctx);
  if (!who.ok) return who.response;
  const read = await readJson(request, bodyOf(["postId"]));
  if (!read.ok) return read.response;
  const outcome = await removeClassPost(num(read.value.postId), { account: who.account, role: who.role }, who.orgId);
  if (outcome === "not_yours") return NextResponse.json({ error: "Only the person who posted it, or the business's owner or an admin, can remove this update." }, { status: 403 });
  if (outcome === "missing") return NextResponse.json({ error: "That update was already removed." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
