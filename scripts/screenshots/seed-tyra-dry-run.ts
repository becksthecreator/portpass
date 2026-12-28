// Tyra's Tutoring go-live dry run (tandem job 19, 28 Dec 2026): a copy of
// her draft as it stands on live today, on the throwaway local stack that
// .github/workflows/tyra-dry-run.yml starts. It never runs against a real
// project (assertLocalSupabase).
//
// Only the text on her own page is copied: the business name, one-liner,
// description and the class card's summary, schedule and list. No contact
// detail is copied: her saved WhatsApp number stays on live only. Like
// live, the class card is priced per term with no link, and there is no
// class or term: docs/briefs/tyra-go-live-runbook.md adds them.
import { createClient } from "@supabase/supabase-js";
import { assertLocalSupabase } from "../../lib/localStackOnly.mjs";

const DESCRIPTION = [
  "Learn from a biologist in a group of up to 10 students. Build scientific thinking through practical biology activities and timed mock assessments. Each month, parents receive an individual progress report showing strengths and what to practise next.",
  "Classes meet online on Fridays from 5 to 7 pm Nassau time, 22 January through 30 April 2027. Registration runs from 14 December 2026 through 18 January 2027. Tuition is B$400 per month for four months (B$1,600 total), paid directly to Tyra by wire transfer.",
].join("\n\n");

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set.");
  assertLocalSupabase();
  const db = createClient(url, key);

  const { data: org, error: orgError } = await db
    .from("organizations")
    .insert({
      name: "Tyra's Tutoring and Success Center",
      slug: "tyras-tutoring",
      primary_category: "education",
      subcategory: "tutoring",
      status: "draft",
      is_published: false,
      island: "New Providence",
      area: "Nassau",
      one_liner: "BGCSE Biology Mastery 2027 · Online Fridays, 5–7 pm · B$400/month for 4 months",
      description: DESCRIPTION,
      brand_color: "#14303d",
      // A TEST stand-in mark (not her logo) so the shots show where a logo sits.
      logo_url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%2362078A'/%3E%3Ctext x='32' y='43' font-family='Arial' font-weight='700' font-size='28' fill='%23F7A3A0' text-anchor='middle'%3ETT%3C/text%3E%3C/svg%3E",
      payment_methods: [],
    })
    .select("id")
    .single();
  if (orgError || !org) throw new Error(`Could not copy the draft business: ${orgError?.message}`);

  const { error: offeringError } = await db.from("offerings").insert({
    organization_id: org.id,
    type: "service",
    slug: "bgcse-biology-mastery-programme-2027",
    name: "BGCSE Biology Mastery Program 2027",
    summary: "B$400 per month for four months (B$1,600 total). Online Fridays, 5–7 pm Nassau time, 22 January–30 April 2027. Limited to 10 students. Register 14 December 2026–18 January 2027. Pay Tyra directly by CIBC wire transfer.",
    schedule_text: "Fridays 5:00–7:00pm · 22 Jan to 30 Apr 2027",
    capacity: 10,
    inclusions: [
      "Small group Biology instruction",
      "Monthly practical Biology experiences",
      "Monthly timed mock assessments",
      "Individual monthly academic progress reports",
      "Weekly examination-style practice and feedback",
      "Personalised academic improvement targets",
      "Access to our digital Biology Learning Hub",
    ],
    price_cents: 160000,
    price_unit: "per_term",
    sort_order: 0,
    is_published: true,
  });
  if (offeringError) throw new Error(`Could not copy the class card: ${offeringError.message}`);
  console.log("Copied the draft business and its class card (local stack).");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
