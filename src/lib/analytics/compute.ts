import { OPTIONS, type ChoiceQuestionId, type Segment } from "@/lib/questionnaire/definition";
import { bucketOf, grainFor, inPeriod, type Grain, type Period } from "./dates";
import type { VisitRecord } from "./normalize";

/**
 * Dashboard metrics. Every figure states its denominator:
 *  - NPS, averages and segment shares use VALID SCORES in the period (partial
 *    responses included — the score is captured on the first tap).
 *  - Driver questions use completed responses of the segment that was asked.
 *  - Response rate uses links SENT in the period (cohort), so it is only shown
 *    when "Link Sent At" exists; walk-ins have no denominator.
 */

export const MIN_SAMPLE = 10;

export interface Filters {
  store?: string;
  exec?: string;
}

export interface ScoreStats {
  n: number;
  promoters: number;
  passives: number;
  detractors: number;
  nps: number | null; // −100…+100
  avg: number | null; // 0…10
}

export function scoreStats(scores: number[]): ScoreStats {
  const n = scores.length;
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  const passives = n - promoters - detractors;
  return {
    n,
    promoters,
    passives,
    detractors,
    nps: n ? Math.round(((promoters - detractors) / n) * 1000) / 10 : null,
    avg: n ? Math.round((scores.reduce((a, b) => a + b, 0) / n) * 100) / 100 : null,
  };
}

export interface Breakdown {
  question: ChoiceQuestionId;
  /** Completed responses of the segment that answered this question. */
  denominator: number;
  items: { id: string; count: number; share: number }[];
}

function breakdown(records: VisitRecord[], q: ChoiceQuestionId): Breakdown {
  const answered = records.filter((r) => r[q as keyof VisitRecord]);
  const denominator = answered.length;
  const items = OPTIONS[q]
    .map((o) => {
      const count = answered.filter((r) => r[q as keyof VisitRecord] === o.id).length;
      return { id: o.id, count, share: denominator ? count / denominator : 0 };
    })
    .sort((a, b) => b.count - a.count);
  return { question: q, denominator, items };
}

export interface GroupRow {
  key: string;
  stats: ScoreStats;
  completed: number;
  requests: number | null;
  responseRate: number | null;
  callbacks: number;
  topIssue: string | null;
  topLoved: string | null;
  courtesy: Breakdown;
  lowSample: boolean;
}

export interface TrendPoint {
  key: string;
  label: string;
  stats: ScoreStats;
}

export interface Overview {
  period: Period;
  grain: Grain;
  requests: number; // personalised links sent in the period
  responsesFromRequests: number; // of those links, how many have a score
  responseRate: number | null;
  responses: number; // scores recorded in the period (links + walk-ins)
  completed: number;
  partial: number;
  completionRate: number | null;
  walkIns: number;
  stats: ScoreStats;
  distribution: number[]; // 0..10
  trend: TrendPoint[];
  drivers: { promoter: Breakdown; passive: Breakdown; detractor: Breakdown };
  courtesy: Breakdown;
  source: Breakdown;
  occasion: Breakdown;
  callbacksOpen: number;
  callbacksInPeriod: number;
  upcomingOccasions: number;
  byStore: GroupRow[];
  byExec: GroupRow[];
  mirrorFailures: number;
  legacyRows: number;
  hasStoreData: boolean;
}

export function applyFilters(records: VisitRecord[], f: Filters): VisitRecord[] {
  return records.filter((r) => (!f.store || r.store === f.store) && (!f.exec || r.exec === f.exec));
}

const TIMING_DAYS: Record<string, number> = { within_1_month: 31, "1_3_months": 92, "3_6_months": 183 };

/** An occasion is "upcoming" while now is before the latest date its timing range allows. */
export function occasionWindow(r: VisitRecord): { from: Date; to: Date } | null {
  if (!r.occasion || r.occasion === "none" || !r.timing) return null;
  const base = r.completedAt ?? r.ratedAt;
  if (!base) return null;
  const startDays = r.timing === "within_1_month" ? 0 : r.timing === "1_3_months" ? 31 : 92;
  return { from: new Date(base.getTime() + startDays * 86400000), to: new Date(base.getTime() + TIMING_DAYS[r.timing]! * 86400000) };
}

function group(records: VisitRecord[], period: Period, keyOf: (r: VisitRecord) => string): GroupRow[] {
  const keys = [...new Set(records.map(keyOf).filter(Boolean))];
  return keys
    .map((key) => {
      const all = records.filter((r) => keyOf(r) === key);
      const scored = all.filter((r) => r.score !== null && inPeriod(r.ratedAt, period));
      const sent = all.filter((r) => r.kind === "visit" && inPeriod(r.sentAt, period));
      const stats = scoreStats(scored.map((r) => r.score!));
      const completed = scored.filter((r) => r.completed);
      const top = (q: "issue" | "loved") => breakdown(completed, q).items.find((i) => i.count > 0)?.id ?? null;
      return {
        key,
        stats,
        completed: completed.length,
        requests: sent.length || null,
        responseRate: sent.length ? sent.filter((r) => r.score !== null).length / sent.length : null,
        callbacks: scored.filter((r) => r.callbackRequested).length,
        topIssue: top("issue"),
        topLoved: top("loved"),
        courtesy: breakdown(completed, "courtesy"),
        lowSample: stats.n < MIN_SAMPLE,
      };
    })
    .filter((g) => g.stats.n > 0 || (g.requests ?? 0) > 0)
    .sort((a, b) => b.stats.n - a.stats.n);
}

export function computeOverview(all: VisitRecord[], period: Period, filters: Filters, now = new Date()): Overview {
  const records = applyFilters(all, filters);
  const requestsInPeriod = records.filter((r) => r.kind === "visit" && inPeriod(r.sentAt, period));
  const scored = records.filter((r) => r.score !== null && inPeriod(r.ratedAt, period));
  const completed = scored.filter((r) => r.completed);
  const stats = scoreStats(scored.map((r) => r.score!));

  const firstDate = scored.reduce<Date | null>((m, r) => (!m || r.ratedAt! < m ? r.ratedAt : m), null);
  const spanDays = firstDate ? Math.max(1, Math.ceil((now.getTime() - firstDate.getTime()) / 86400000)) : 30;
  const grain = grainFor(period, spanDays);
  const buckets = new Map<string, { label: string; start: number; scores: number[] }>();
  for (const r of scored) {
    const b = bucketOf(r.ratedAt!, grain);
    const e = buckets.get(b.key) ?? { label: b.label, start: b.start.getTime(), scores: [] };
    e.scores.push(r.score!);
    buckets.set(b.key, e);
  }
  const trend = [...buckets.entries()].sort((a, b) => a[1].start - b[1].start).map(([key, v]) => ({ key, label: v.label, stats: scoreStats(v.scores) }));

  const bySeg = (s: Segment) => completed.filter((r) => r.segment === s);
  const distribution = Array.from({ length: 11 }, (_, i) => scored.filter((r) => r.score === i).length);
  const responsesFromRequests = requestsInPeriod.filter((r) => r.score !== null).length;

  return {
    period,
    grain,
    requests: requestsInPeriod.length,
    responsesFromRequests,
    responseRate: requestsInPeriod.length ? responsesFromRequests / requestsInPeriod.length : null,
    responses: scored.length,
    completed: completed.length,
    partial: scored.length - completed.length,
    completionRate: scored.length ? completed.length / scored.length : null,
    walkIns: scored.filter((r) => r.kind === "walkin").length,
    stats,
    distribution,
    trend,
    drivers: { promoter: breakdown(bySeg("promoter"), "loved"), passive: breakdown(bySeg("passive"), "make10"), detractor: breakdown(bySeg("detractor"), "issue") },
    courtesy: breakdown(completed.filter((r) => r.segment !== "promoter"), "courtesy"),
    source: breakdown(bySeg("promoter"), "source"),
    occasion: breakdown(completed.filter((r) => r.segment !== "detractor"), "occasion"),
    callbacksOpen: records.filter((r) => r.callbackRequested && r.callbackStatus !== "Resolved").length,
    callbacksInPeriod: scored.filter((r) => r.callbackRequested).length,
    upcomingOccasions: records.filter((r) => {
      const w = occasionWindow(r);
      return w && w.to > now;
    }).length,
    byStore: group(records, period, (r) => r.store),
    byExec: group(records, period, (r) => r.exec),
    mirrorFailures: records.filter((r) => /^FAILED|^PENDING/.test(r.formMirror) && r.completedAt && now.getTime() - r.completedAt.getTime() > 15 * 60000).length,
    legacyRows: scored.filter((r) => r.legacyParsed).length,
    hasStoreData: records.some((r) => r.store),
  };
}
