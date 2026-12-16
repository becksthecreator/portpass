import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Futprep's private-session prices (Bex, 16 Dec 2026): $40 for 30 minutes,
// $80 for 60. The migration must change those two rows only, and only while
// they still hold the old values, so it can never overwrite a price someone
// has since changed. (It was also dry-run read-only against the live
// database: the guard matches exactly offerings 13 and 37. See the report.)
const sql = readFileSync("supabase/migrations/202610280028_futprep_private_session_prices.sql", "utf8");
const code = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");

describe("migration 202610280028: Futprep private-session prices", () => {
  it("is one update of offerings, and nothing else", () => {
    const statements = code.split(";").map((s) => s.trim()).filter(Boolean);
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/^update public\.offerings f/);
    expect(code).not.toMatch(/\b(insert|delete|drop|alter|create|truncate|grant)\b/i);
  });

  it("sets only the price, the price bullets and updated_at", () => {
    const set = code.slice(code.indexOf(" set "), code.indexOf(" from "));
    expect(set.match(/(\w+) =/g)).toEqual(["price_cents =", "inclusions =", "updated_at ="]);
  });

  it("moves the 30-minute session from $35 to $40 and the 60-minute one from $70 to $80", () => {
    expect(code).toContain("('private-1on1', 3500, array['30 minutes', '1 child', '$35 a session']::text[], 4000, array['30 minutes', '1 child', '$40 a session']::text[])");
    expect(code).toContain("('private-60',   7000, array['60 minutes', '1 child', '$70 a session']::text[], 8000, array['60 minutes', '1 child', '$80 a session']::text[])");
    // No other offering is named.
    expect(code.match(/\('[a-z0-9-]+',/g)).toEqual(["('private-1on1',", "('private-60',"]);
  });

  it("changes a row only while it is still Futprep's, that slug, and the old price and bullets", () => {
    for (const guard of ["f.organization_id = o.id", "o.slug = 'futprep'", "f.type = 'service'", "f.slug = v.slug", "f.price_cents = v.old_price_cents", "f.inclusions = v.old_inclusions"]) {
      expect(code).toContain(guard);
    }
  });
});
