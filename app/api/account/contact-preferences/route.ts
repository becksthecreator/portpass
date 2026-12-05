import { NextResponse } from "next/server";
import { recordPromotionChoice } from "@/db/promotions";
import { bodyOf, readJson } from "@/lib/api/body";
import { requireSignedInApi } from "@/lib/auth/guards";
import { createRateLimiter } from "@/lib/auth/rateLimit";
import { parsePromotionChoice } from "@/lib/promotions";

const limited = createRateLimiter(20, 10 * 60_000);
const Body = bodyOf(["email", "text"]);

// A signed-in person changes their own "offers and news" choice (My
// account → Contact preferences). The account, email and phone are taken
// from the session, never from the request. A yes to texts needs the
// phone number on the account.
export async function PATCH(request: Request) {
  const auth = await requireSignedInApi();
  if (!auth.ok) return auth.response;
  if (limited(auth.session.userId)) return NextResponse.json({ error: "Too many changes in a row. Wait a few minutes." }, { status: 429 });
  const read = await readJson(request, Body);
  if (!read.ok) return read.response;
  const choice = parsePromotionChoice(read.value);
  const phone = auth.session.profile?.phoneE164 ?? null;
  if (choice.text && !phone) return NextResponse.json({ error: "Add a phone number to your account first, then texts can be switched on." }, { status: 400 });
  try {
    const saved = await recordPromotionChoice({ userId: auth.session.userId, email: auth.session.email, phoneE164: phone, choice, source: "account" });
    return NextResponse.json({ ok: true, email: saved?.emailOptIn ?? false, text: saved?.textOptIn ?? false }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("account: contact preferences not saved", (error as { code?: string } | null)?.code ?? "");
    return NextResponse.json({ error: "Could not save your choice. Please try again." }, { status: 500 });
  }
}
