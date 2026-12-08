import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { INDUSTRIES } from "./industries";
import { INTEREST_CATEGORIES, isInterestCategory, NOT_LISTED_CATEGORY } from "./interestCategories";

// The database's check on interest_submissions.category, as the newest
// migration that sets it says.
function categoriesInNewestMigration(): string[] {
  const dir = join(process.cwd(), "supabase", "migrations");
  const files = readdirSync(dir).filter((file) => file.endsWith(".sql")).sort();
  const newest = files.filter((file) => readFileSync(join(dir, file), "utf8").includes("add constraint interest_submissions_category_check")).at(-1)!;
  const sql = readFileSync(join(dir, newest), "utf8");
  const list = sql.slice(sql.indexOf("add constraint interest_submissions_category_check"));
  return Array.from(list.slice(0, list.indexOf("));")).matchAll(/'([a-z-]+)'/g), (m) => m[1]);
}

describe("interest categories", () => {
  it("match the database's list exactly", () => {
    expect([...INTEREST_CATEGORIES].sort()).toEqual(categoriesInNewestMigration().sort());
  });

  it("take every industry and 'not listed'", () => {
    for (const industry of INDUSTRIES) expect(isInterestCategory(industry.slug)).toBe(true);
    expect(isInterestCategory(NOT_LISTED_CATEGORY)).toBe(true);
    expect(isInterestCategory("crypto")).toBe(false);
  });

  it("fit the API's 40-character cap", () => {
    for (const category of INTEREST_CATEGORIES) expect(category.length).toBeLessThanOrEqual(40);
  });
});
