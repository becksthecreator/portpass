import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nassauToday } from "@/lib/futprepTerms";
import { assertLocalSupabase } from "@/lib/localStackOnly.mjs";
import { createBusinessProgram } from "./businessRegistrations";
import { classRecipients, createClassPost, emailedPostsLastHour, findFeedClass, listClassPosts, listFeedClasses, listParentFeed, removeClassPost } from "./classFeed";

// Class updates for any business (Dec 2026), against CI's local Supabase
// stack: two TEST businesses, each with a class; a post to one is never
// seen by, sent to, or removable from the other, and none of it touches
// Futprep's feed. TEST people at @example.com (never emailed, lib/email.ts);
// every row is "TEST delete" and removed afterwards. Local stack only.
const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const TAG = crypto.randomUUID().slice(0, 6);
const today = nassauToday();
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const email = (who: string) => `test-delete-feed-${TAG}-${who}@example.com`;

let actor = "";
let orgId = 0;
let otherOrgId = 0;
const cls: Record<"mine" | "other", { programId: number; termId: number }> = {} as never;
let regCount = 0;

async function makeClass(key: "mine" | "other", organizationId: number) {
  const made = await createBusinessProgram(organizationId, {
    programType: "term", name: `TEST delete ${TAG} ${key} BGCSE prep`, audience: "mixed", ageMin: 14, ageMax: 18,
    dayOfWeek: "Friday", startTime: "4:00 PM", endTime: "6:00 PM", location: "Online (TEST)", capacity: 10,
    termName: "TEST term", termStartDate: day(-7), termEndDate: day(49), weeklyFeeCents: 3000, termFeeCents: 30000, registrationClosesAt: null,
  }, actor);
  const { data: term } = await db.from("program_terms").select("id").eq("program_id", made.id).single();
  cls[key] = { programId: made.id, termId: Number(term!.id) };
}

async function student(key: "mine" | "other", organizationId: number, who: string, status = "confirmed") {
  regCount += 1;
  const { error } = await db.from("registrations").insert({
    reference_code: `PP-F${TAG.toUpperCase()}${regCount}`.slice(0, 20), organization_id: organizationId, program_id: cls[key].programId, term_id: cls[key].termId,
    parent_name: "TEST delete Parent", parent_email: email(who), parent_phone: "242-555-0102",
    child_name: `Student TEST delete ${TAG}`, child_dob: day(-365 * 15),
    payment_frequency: "term", payment_method: "cash", amount_due_cents: 30000,
    registration_status: status, payment_status: "pending", consent_version: "test", consent_accepted: true, submitted_at: new Date().toISOString(),
  });
  expect(error).toBeNull();
}

beforeAll(async () => {
  assertLocalSupabase();
  const created = await db.auth.admin.createUser({ email: `test-delete-feed-${TAG}@test.portpass.local`, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`Could not create the test user: ${created.error?.message}`);
  actor = created.data.user.id;
  const { data: orgs, error } = await db
    .from("organizations")
    .insert([
      { name: `TEST delete ${TAG} Tutoring`, slug: `test-delete-tutor-${TAG}`, primary_category: "services", status: "draft" },
      { name: `TEST delete ${TAG} Other`, slug: `test-delete-feedother-${TAG}`, primary_category: "services", status: "draft" },
    ])
    .select("id,slug");
  if (error || !orgs) throw new Error(`Could not seed the TEST businesses: ${error?.message}`);
  orgId = Number(orgs.find((o) => String(o.slug).includes("tutor"))!.id);
  otherOrgId = Number(orgs.find((o) => String(o.slug).includes("feedother"))!.id);
  await makeClass("mine", orgId);
  await makeClass("other", otherOrgId);
  await student("mine", orgId, "one");
  await student("mine", orgId, "two", "pending"); // not in the class until confirmed
  await student("other", otherOrgId, "three");
});

afterAll(async () => {
  for (const id of [orgId, otherOrgId].filter(Boolean)) {
    await db.from("class_posts").delete().eq("organization_id", id);
    const { data: programs } = await db.from("programs").select("id").eq("organization_id", id);
    const ids = (programs ?? []).map((p) => p.id);
    if (ids.length) {
      await db.from("registrations").delete().in("program_id", ids);
      await db.from("sessions").delete().in("program_id", ids);
      await db.from("program_terms").delete().in("program_id", ids);
      await db.from("programs").delete().in("id", ids);
    }
    await db.from("locations").delete().eq("organization_id", id);
    await db.from("audit_log").delete().eq("organization_id", id);
    await db.from("organizations").delete().eq("id", id);
  }
  if (actor) {
    await db.from("audit_log").delete().eq("actor_user_id", actor);
    await db.auth.admin.deleteUser(actor);
  }
});

describe("class updates for any business", () => {
  let postId = 0;

  it("lists only the business's own classes, counting confirmed families", async () => {
    const classes = await listFeedClasses(today, orgId);
    expect(classes.map((c) => c.programId)).toEqual([cls.mine.programId]);
    expect(classes[0].families).toBe(1);
  });

  it("never finds or posts to another business's class", async () => {
    expect(await findFeedClass(cls.mine.programId, cls.mine.termId, otherOrgId)).toBeNull();
    expect(await findFeedClass(cls.mine.programId, cls.mine.termId)).toBeNull(); // no id means Futprep's
    await expect(createClassPost({ programId: cls.mine.programId, termId: cls.mine.termId, body: "TEST", authorAccount: "user:x", authorName: "TEST", organizationId: otherOrgId })).rejects.toThrow("CLASS_NOT_FOUND");
  });

  it("posts to its own class, and only that business reads it", async () => {
    const post = await createClassPost({ programId: cls.mine.programId, termId: cls.mine.termId, body: `TEST delete ${TAG}: today's link is in your email.`, authorAccount: `user:${actor}`, authorName: "TEST Tutor", organizationId: orgId });
    postId = post.id;
    expect((await listClassPosts(cls.mine.programId, cls.mine.termId, 30, orgId)).map((p) => p.id)).toEqual([postId]);
    expect(await listClassPosts(cls.mine.programId, cls.mine.termId, 30, otherOrgId)).toEqual([]);
    expect(await listClassPosts(cls.mine.programId, cls.mine.termId)).toEqual([]); // Futprep's feed
    expect(await emailedPostsLastHour(cls.mine.programId, cls.mine.termId, new Date(), orgId)).toBe(1);
  });

  it("emails confirmed families of that class only", async () => {
    expect(await classRecipients(cls.mine.programId, cls.mine.termId, orgId)).toEqual([email("one")]);
    expect(await classRecipients(cls.other.programId, cls.other.termId, orgId)).toEqual([]);
  });

  it("shows a student the updates for their class with this business, and nothing else", async () => {
    const mine = await listParentFeed(email("one"), 50, orgId);
    expect(mine.posts.map((p) => p.id)).toEqual([postId]);
    expect((await listParentFeed(email("one"), 50, otherOrgId)).posts).toEqual([]);
    expect((await listParentFeed(email("two"), 50, orgId)).classes).toEqual([]); // pending
    expect((await listParentFeed(email("three"), 50, orgId)).classes).toEqual([]); // the other business's student
  });

  it("lets staff remove only their own post, an owner or admin any, and never from another business", async () => {
    expect(await removeClassPost(postId, { account: `user:${actor}`, role: "org_admin" }, otherOrgId)).toBe("missing");
    expect(await removeClassPost(postId, { account: "user:someone-else", role: "org_staff" }, orgId)).toBe("not_yours");
    expect(await removeClassPost(postId, { account: "user:someone-else", role: "org_owner" }, orgId)).toBe("removed");
    expect(await listClassPosts(cls.mine.programId, cls.mine.termId, 30, orgId)).toEqual([]);
  });
});
