import { inPeriod } from "@/lib/analytics/dates";
import { applyFilters } from "@/lib/analytics/compute";
import type { VisitRecord } from "@/lib/analytics/normalize";
import { one, parseQuery, type SearchParams } from "./filters";

export const PAGE_SIZE = 50;

/** Feedback explorer filtering — shared by the page and the CSV export so both always agree. */
export function exploreRecords(records: VisitRecord[], sp: SearchParams, now = new Date()) {
  const q = parseQuery(sp, now);
  const rating = one(sp.rating);
  const segment = one(sp.segment);
  const completion = one(sp.completion);
  const callback = one(sp.callback);
  const occasion = one(sp.occasion);
  const language = one(sp.language);
  const ref = one(sp.ref)?.toLowerCase();
  const rows = applyFilters(records, q.filters)
    .filter((r) => r.score !== null && inPeriod(r.ratedAt, q.period))
    .filter((r) => !rating || r.score === Number(rating))
    .filter((r) => !segment || r.segment === segment)
    .filter((r) => !completion || (completion === "completed" ? r.completed : !r.completed))
    .filter((r) => !callback || (callback === "requested" ? r.callbackRequested : callback === "open" ? r.callbackRequested && r.callbackStatus !== "Resolved" : r.callbackStatus === callback))
    .filter((r) => !occasion || r.occasion === occasion)
    .filter((r) => !language || r.language === language)
    .filter((r) => !ref || r.ref.toLowerCase().includes(ref))
    .sort((a, b) => (b.ratedAt?.getTime() ?? 0) - (a.ratedAt?.getTime() ?? 0));
  return { rows, query: q };
}
