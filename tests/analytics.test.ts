import { describe, expect, it } from "vitest";
import { computeOverview, occasionWindow, scoreStats } from "@/lib/analytics/compute";
import { bucketOf, inPeriod, istDayKey, resolvePeriod } from "@/lib/analytics/dates";
import { normalizeVisit, parseLegacySummary } from "@/lib/analytics/normalize";
import { safeCell, toCsv } from "@/lib/analytics/csv";
import type { RawVisit } from "@/lib/feedback/types";

const iso = (s: string) => new Date(s).toISOString();

describe("NPS", () => {
  it("is %promoters − %detractors over valid scores", () => {
    // 5 promoters, 3 passives, 2 detractors → 50% − 20% = 30
    expect(scoreStats([10, 9, 9, 10, 9, 7, 8, 7, 3, 6]).nps).toBe(30);
  });
  it("spans −100…+100 and is not the average", () => {
    expect(scoreStats([0, 1, 2]).nps).toBe(-100);
    expect(scoreStats([9, 10]).nps).toBe(100);
    const s = scoreStats([8, 8, 8, 8]);
    expect(s.nps).toBe(0);
    expect(s.avg).toBe(8);
  });
  it("handles empty sets", () => expect(scoreStats([])).toMatchObject({ n: 0, nps: null, avg: null }));
  it("6 is a detractor and 7 is not", () => {
    expect(scoreStats([6]).detractors).toBe(1);
    expect(scoreStats([7]).passives).toBe(1);
  });
});

describe("Asia/Kolkata periods", () => {
  const now = new Date("2026-03-15T20:00:00Z"); // 16 Mar 01:30 IST
  it("'today' follows the IST calendar day", () => {
    const p = resolvePeriod("today", now);
    expect(istDayKey(p.start!)).toBe("2026-03-16");
    expect(p.start!.toISOString()).toBe("2026-03-15T18:30:00.000Z");
    expect(inPeriod(new Date("2026-03-15T18:29:59Z"), p)).toBe(false);
    expect(inPeriod(new Date("2026-03-15T18:30:00Z"), p)).toBe(true);
  });
  it("previous month is a whole IST month", () => {
    const p = resolvePeriod("prev-month", now);
    expect(p.start!.toISOString()).toBe("2026-01-31T18:30:00.000Z");
    expect(p.end!.toISOString()).toBe("2026-02-28T18:30:00.000Z");
  });
  it("custom ranges are inclusive and validated", () => {
    const p = resolvePeriod("custom", now, "2026-01-01", "2026-01-31");
    expect(p.days).toBe(31);
    expect(resolvePeriod("custom", now, "2026-02-01", "2026-01-01").preset).toBe("30d");
  });
  it("weeks start on Monday in IST", () => {
    expect(bucketOf(new Date("2026-03-15T19:00:00Z"), "week").key).toBe("2026-03-16"); // Monday 00:30 IST
  });
});

describe("legacy summary parsing", () => {
  it("recovers every answer the original page wrote", () => {
    expect(parseLegacySummary("Loved: Designs & collection | Occasion: Wedding in family (1–3 months) | Heard via: Instagram | Note: Lovely | really [OK to share]")).toEqual({
      loved: "Designs & collection",
      occasion: "Wedding in family",
      timing: "1–3 months",
      source: "Instagram",
      note: "Lovely | really",
      shareable: true,
    });
  });
  it("detractor with callback", () => {
    expect(parseLegacySummary("Issue: Billing / exchange issue | Callback: YES")).toEqual({ issue: "Billing / exchange issue", callback: "YES" });
  });
  it("note only", () => expect(parseLegacySummary("Note: x")).toEqual({ note: "x" }));
});

describe("normalisation", () => {
  const base: RawVisit = { kind: "visit", ref: "MK1", score: 9, ratedAt: iso("2026-03-10T10:00:00Z"), sentAt: iso("2026-03-10T08:00:00Z") };
  it("legacy row with summary counts as completed with parsed answers", () => {
    const r = normalizeVisit({ ...base, remarks: "Loved: Trust & purity | Heard via: Google" });
    expect(r).toMatchObject({ completed: true, loved: "trust", source: "google", legacyParsed: true });
  });
  it("score without answers is partial", () => {
    expect(normalizeVisit(base).completed).toBe(false);
  });
  it("callback requests default to Pending", () => {
    expect(normalizeVisit({ ...base, score: 2, callback: "YES – call within 24h", remarks: "Issue: Staff behaviour | Callback: YES" }).callbackStatus).toBe("Pending");
  });
  it("rejects invalid scores", () => {
    expect(normalizeVisit({ ...base, score: "11" }).score).toBeNull();
    expect(normalizeVisit({ ...base, score: "" }).score).toBeNull();
  });
});

describe("overview", () => {
  const now = new Date("2026-03-20T12:00:00Z");
  const rows: RawVisit[] = [
    { kind: "visit", ref: "a", store: "Bandra", exec: "E1", sentAt: iso("2026-03-18T05:00:00Z"), score: 10, ratedAt: iso("2026-03-18T06:00:00Z"), completedAt: iso("2026-03-18T06:01:00Z"), loved: "Designs & collection", occasionAnswer: "Wedding in family", occasion: "Wedding in family", timing: "Within 1 month", source: "Google" },
    { kind: "visit", ref: "b", store: "Bandra", exec: "E1", sentAt: iso("2026-03-18T05:00:00Z"), score: 3, ratedAt: iso("2026-03-18T07:00:00Z") },
    { kind: "visit", ref: "c", store: "Ahmedabad", exec: "E2", sentAt: iso("2026-03-19T05:00:00Z") },
    { kind: "walkin", ref: "w", score: 8, ratedAt: iso("2026-03-19T09:00:00Z"), completedAt: iso("2026-03-19T09:02:00Z"), make10: "Faster service", courtesy: "Good", occasionAnswer: "Nothing planned" },
    { kind: "visit", ref: "old", store: "Bandra", sentAt: iso("2025-01-01T05:00:00Z"), score: 0, ratedAt: iso("2025-01-01T06:00:00Z") },
  ];
  const recs = rows.map(normalizeVisit);
  const o = computeOverview(recs, resolvePeriod("30d", now), {}, now);
  it("separates requests, responses, partials and walk-ins", () => {
    expect(o).toMatchObject({ requests: 3, responsesFromRequests: 2, responses: 3, completed: 2, partial: 1, walkIns: 1 });
    expect(o.responseRate).toBeCloseTo(2 / 3);
  });
  it("includes partial scores in NPS (score captured on first tap)", () => {
    expect(o.stats).toMatchObject({ n: 3, promoters: 1, passives: 1, detractors: 1, nps: 0 });
  });
  it("driver denominators are per-question", () => {
    expect(o.drivers.promoter.denominator).toBe(1);
    expect(o.drivers.passive.denominator).toBe(1);
    expect(o.drivers.detractor.denominator).toBe(0); // the detractor never finished
  });
  it("store filter", () => {
    const f = computeOverview(recs, resolvePeriod("30d", now), { store: "Bandra" }, now);
    expect(f.stats.n).toBe(2);
  });
  it("upcoming occasions use the timing window", () => {
    expect(o.upcomingOccasions).toBe(1);
    expect(occasionWindow(recs[0]!)!.to.toISOString()).toBe("2026-04-18T06:01:00.000Z");
  });
  it("empty dataset", () => {
    const e = computeOverview([], resolvePeriod("7d", now), {}, now);
    expect(e).toMatchObject({ responses: 0, responseRate: null, completionRate: null });
    expect(e.stats.nps).toBeNull();
  });
  it("low samples are flagged", () => expect(o.byExec.every((g) => g.lowSample)).toBe(true));
});

describe("CSV", () => {
  it("neutralises formula injection", () => {
    for (const v of ["=HYPERLINK(\"x\")", "+1", "-2+3", "@SUM(A1)", "\tx", "\rx"]) expect(safeCell(v).startsWith("\"'")).toBe(true);
    expect(safeCell("Bandra")).toBe('"Bandra"');
    expect(safeCell('say "hi"')).toBe('"say ""hi"""');
  });
  it("adds a BOM for non-Latin remarks", () => {
    expect(toCsv(["a"], [["ગુજરાતી"]]).startsWith("\uFEFF")).toBe(true);
  });
});
