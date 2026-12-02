import type { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth/session";
import { toCsv } from "@/lib/analytics/csv";
import { exploreRecords } from "@/lib/manage/explorer";
import { loadRecords } from "@/lib/server/dashboardData";
import { json } from "@/lib/server/http";
import { log } from "@/lib/server/log";
import { OPTIONS, type ChoiceQuestionId } from "@/lib/questionnaire/definition";

const label = (q: ChoiceQuestionId, id: string | null) => (id ? (OPTIONS[q].find((o) => o.id === id)?.legacy ?? id) : "");
const ist = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" }).format(d) : "");

/** CSV export of the explorer's current filter. Contains personal data → managers only. */
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user) return json({ status: "unauthorised" }, 401);
  if (user.role !== "manager") return json({ status: "forbidden" }, 403);
  try {
    const { records } = await loadRecords();
    const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
    const { rows } = exploreRecords(records, sp);
    const csv = toCsv(
      ["Reference", "Type", "Rated (IST)", "Completed (IST)", "Score", "Segment", "Customer", "Phone", "Store", "Executive", "Loved most", "To make it 10", "Issue", "Courtesy", "Occasion", "Timing", "Heard via", "Callback", "Callback status", "Remark", "Testimonial consent", "Language"],
      rows.map((r) => [
        r.ref, r.kind, ist(r.ratedAt), ist(r.completedAt), r.score, r.segment ?? "", r.name, r.phone, r.store, r.exec,
        label("loved", r.loved), label("make10", r.make10), label("issue", r.issue), label("courtesy", r.courtesy),
        label("occasion", r.occasion), label("timing", r.timing), label("source", r.source),
        r.callbackRequested ? "Yes" : "", r.callbackStatus ?? "", r.note, r.consent ? "Yes" : "", r.language ?? "",
      ]),
    );
    log.info("manage.export", { rows: rows.length });
    const day = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mk-feedback-${day}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    log.error("manage.export_failed", (err as Error).message);
    return json({ status: "unavailable" }, 503);
  }
}
