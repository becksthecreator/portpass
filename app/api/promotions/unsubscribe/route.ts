import { NextResponse } from "next/server";
import { unsubscribeByToken } from "@/db/promotions";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { looksLikeUnsubscribeToken } from "@/lib/promotions";

const limited = createRateLimiter(30, 10 * 60_000);

// Stops offers and news by email, with no sign-in: the token in the link
// is the proof. Two callers:
// - a mail app's own Unsubscribe button (List-Unsubscribe-Post, RFC 8058),
//   which POSTs "List-Unsubscribe=One-Click" and wants a plain 200;
// - the Unsubscribe button on /unsubscribe, a plain form, which is sent
//   back to that page to say it's done.
// Opening a link never unsubscribes anyone (mail scanners open links); only
// a POST does.
export async function POST(request: Request) {
  const url = new URL(request.url);
  if (limited(clientIp(request))) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const form = await request.formData().catch(() => null);
  const token = url.searchParams.get("t") ?? (typeof form?.get("t") === "string" ? (form!.get("t") as string) : "");
  const fromPage = form?.get("from") === "page";
  const back = (state: "done" | "failed") => NextResponse.redirect(new URL(`/unsubscribe?${state}=1`, url.origin), 303);

  if (!looksLikeUnsubscribeToken(token)) return fromPage ? back("failed") : NextResponse.json({ error: "That link didn't work." }, { status: 400 });
  let found = false;
  try {
    found = await unsubscribeByToken(token);
  } catch (error) {
    console.error("unsubscribe failed", (error as { code?: string } | null)?.code ?? "");
    return fromPage ? back("failed") : NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
  if (fromPage) return back(found ? "done" : "failed");
  return found ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "That link didn't work." }, { status: 404 });
}
