import { beforeEach, describe, expect, it, vi } from "vitest";

// Security & QA on #322: a suspended business posts nothing, and the demo
// business never emails anyone ("Demo: nothing was sent", rule 4). The
// sign-in, the classes and the emails are stand-ins here; the scoping
// itself is db/businessClassFeed.integration.test.ts's.
const state = vi.hoisted(() => ({ status: "live", orgId: 7, demoId: 99 as number | null }));

vi.mock("@/lib/auth/guards", () => ({
  requireOrgRoleApi: vi.fn(async () => ({
    ok: true,
    org: { id: state.orgId, slug: "test-delete-biz", name: "TEST Business", status: state.status },
    membership: { organizationId: state.orgId, role: "org_owner" },
    session: { userId: "test-user", profile: { fullName: "TEST Owner" } },
  })),
}));
vi.mock("@/db/programs", () => ({ futprepOrganizationId: vi.fn(async () => 1) }));
vi.mock("@/db/demo", () => ({ demoOrganizationIdOrNull: vi.fn(async () => state.demoId) }));
vi.mock("@/db/business", () => ({ getBusinessBySlug: vi.fn(async () => ({ slug: "test-delete-biz", primaryCategory: "services" })) }));
vi.mock("@/db/classFeed", () => ({
  findFeedClass: vi.fn(async () => ({ organizationId: state.orgId, programName: "TEST class", termName: "TEST term" })),
  emailedPostsLastHour: vi.fn(async () => 0),
  createClassPost: vi.fn(async (input: { notify?: boolean }) => ({ id: 1, programId: 10, termId: 20, body: "TEST", authorAccount: "user:test-user", authorName: "TEST Owner", emailedCount: 0, createdAt: "2026-12-01T00:00:00Z", notify: input.notify })),
  classRecipients: vi.fn(async () => ["test-delete-family@example.com"]),
  recordEmailed: vi.fn(async () => undefined),
  listClassPosts: vi.fn(async () => []),
  removeClassPost: vi.fn(async () => "removed"),
}));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => "sent") }));
vi.mock("@/lib/afterResponse", () => ({ afterResponse: (fn: () => Promise<void>) => void fn() }));

import { classRecipients, createClassPost } from "@/db/classFeed";
import { sendEmail } from "@/lib/email";
import { POST } from "./route";

const ctx = () => ({ params: Promise.resolve({ id: String(state.orgId) }) });
const post = () =>
  POST(new Request("http://localhost/api/business/orgs/7/class-posts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ programId: 10, termId: 20, body: "TEST update", notify: true }) }), ctx());

beforeEach(() => {
  state.status = "live";
  state.orgId = 7;
  state.demoId = 99;
  vi.mocked(createClassPost).mockClear();
  vi.mocked(classRecipients).mockClear();
  vi.mocked(sendEmail).mockClear();
});

describe("class updates: who may post and email", () => {
  it("emails the class's families for a live business", async () => {
    const answer = await post();
    expect(answer.status).toBe(200);
    expect(await answer.json()).toMatchObject({ emailing: 1 });
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("refuses a suspended business, and saves nothing", async () => {
    state.status = "suspended";
    const answer = await post();
    expect(answer.status).toBe(403);
    expect(createClassPost).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("lets the demo business post, but emails nobody", async () => {
    state.orgId = 99;
    const answer = await post();
    expect(answer.status).toBe(200);
    expect(await answer.json()).toMatchObject({ emailing: 0, demo: true });
    expect(vi.mocked(createClassPost).mock.calls[0][0]).toMatchObject({ notify: false });
    expect(classRecipients).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
