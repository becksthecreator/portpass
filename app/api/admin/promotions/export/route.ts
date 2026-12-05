import { NextResponse } from "next/server";
import { logAudit } from "@/db/audit";
import { listEmailOptIns } from "@/db/promotions";
import { csvCell } from "@/lib/adminBookings";
import { requireAdminApi } from "@/lib/auth/admin";
import { createRateLimiter } from "@/lib/auth/rateLimit";

const limited = createRateLimiter(10, 10 * 60_000);

// Admin -> Contacts: everyone who currently says yes to offers and news
// from PortPass by email, as a CSV: the address, since when, where they
// said it and under which wording. Nothing else about them, and never a
// child. There is no sending tool: this file is the list. Each export is
// written to the audit log.
export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  // Logged in the founder's name, so it must be their own click.
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site" || site === "same-site") return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (limited(auth.session.userId)) return NextResponse.json({ error: "Too many exports in a short time. Try again in a few minutes." }, { status: 429 });

  try {
    const rows = await listEmailOptIns();
    await logAudit({ actorUserId: auth.session.userId, action: "promotions.email_opt_ins_exported", targetTable: "promotion_contacts", after: { rows: rows.length } });
    const lines = [["Email", "Said yes on", "Where", "Wording version"].join(","), ...rows.map((row) => [csvCell(row.email), csvCell(row.since.slice(0, 10)), csvCell(row.source), csvCell(row.wordingVersion)].join(","))];
    const day = new Date().toISOString().slice(0, 10);
    // The byte order mark makes Excel read the file as UTF-8.
    return new NextResponse(`﻿${lines.join("\r\n")}\r\n`, {
      status: 200,
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="portpass-offers-email-yes-${day}.csv"`, "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("admin promotions export", error instanceof Error ? error.message : "");
    return NextResponse.json({ error: "Could not make the export." }, { status: 500 });
  }
}
