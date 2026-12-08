import { describe, expect, it, vi } from "vitest";

// The industry and section counts ("N open") never count the demo
// business (CLAUDE.md rule 10), whatever its published flag says. The fake
// client applies each .eq filter to its rows, the way PostgREST would.
type Row = { organization_id: number; category_id: number; organizations: { is_published: boolean; is_demo: boolean } };
const rows: Row[] = [
  { organization_id: 1, category_id: 10, organizations: { is_published: true, is_demo: false } },
  { organization_id: 2, category_id: 10, organizations: { is_published: true, is_demo: true } },
  { organization_id: 3, category_id: 10, organizations: { is_published: false, is_demo: false } },
];

function query(current: Row[]) {
  return {
    eq(column: string, value: boolean) {
      const key = column.replace("organizations.", "") as keyof Row["organizations"];
      return query(current.filter((row) => row.organizations[key] === value));
    },
    then(resolve: (result: { data: Row[]; error: null }) => unknown) {
      return Promise.resolve({ data: current, error: null }).then(resolve);
    },
  };
}

vi.mock("./supabase", () => ({
  getSupabaseAdmin: () => ({ from: () => ({ select: () => query(rows) }) }),
  throwIfSupabaseError: (error: unknown) => {
    if (error) throw error;
  },
}));
vi.mock("./categories", () => ({ listCategories: async () => [{ id: 10, slug: "weddings", parentId: null }] }));
vi.mock("./registrations", () => ({ ensureFutprepPilotData: async () => undefined }));

import { liveCountsByCategory } from "./organizations";

describe("live counts per section and industry", () => {
  it("count published businesses only, and never the demo", async () => {
    const counts = await liveCountsByCategory({ maxAgeMs: 0 });
    expect(counts.get("weddings")).toBe(1);
  });
});
