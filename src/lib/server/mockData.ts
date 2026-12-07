import "server-only";
import type { RawVisit } from "@/lib/feedback/types";
import { BRANCHES } from "@/config/business";
import { OPTIONS, segmentOf, type Answers } from "@/lib/questionnaire/definition";
import { legacySheetFields, legacySummary } from "@/lib/questionnaire/engine";

/**
 * SYNTHETIC demonstration data for local development. Every name is
 * "Demo Customer NNN", every executive "Demo Executive X", every phone number is
 * in the fictitious 90000 000NN range. It is never real business data and the
 * dashboard shows a "Demonstration data" banner whenever it is in use.
 */

function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOTES = [
  "The team was patient and showed us many designs.",
  "Billing took longer than expected.",
  "बहुत सुंदर डिज़ाइन, स्टाफ़ भी अच्छा था।",
  "ખૂબ સરસ અનુભવ રહ્યો.",
  "Would like more lightweight options.",
  "डिझाइन छान होते, पण थोडा वेळ थांबावे लागले.",
];

export function buildDemoRows(now = Date.now()): RawVisit[] {
  const rnd = prng(19990101);
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rnd() * arr.length)]!;
  const execs = ["Demo Executive A", "Demo Executive B", "Demo Executive C", "Demo Executive D", "Demo Executive E", "Demo Executive F"];
  const scoreWeights = [2, 1, 1, 2, 2, 3, 4, 7, 10, 14, 20];
  const total = scoreWeights.reduce((a, b) => a + b, 0);
  const drawScore = () => {
    let r = rnd() * total;
    for (let i = 0; i < scoreWeights.length; i++) if ((r -= scoreWeights[i]!) < 0) return i;
    return 10;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- synthetic data: ids come from OPTIONS[q] itself
  const opt = (q: keyof typeof OPTIONS): any => pick(OPTIONS[q]).id;

  const rows: RawVisit[] = [];
  for (let i = 1; i <= 180; i++) {
    const daysAgo = Math.floor(rnd() * 120);
    const sent = new Date(now - daysAgo * 86400000 - Math.floor(rnd() * 8) * 3600000);
    const row: RawVisit = {
      kind: "visit",
      ref: "DEMO" + String(i).padStart(4, "0"),
      name: `Demo Customer ${String(i).padStart(3, "0")}`,
      phone: "90000 " + String(i).padStart(5, "0"),
      exec: pick(execs),
      store: pick(BRANCHES),
      sentAt: sent.toISOString(),
      status: "Link sent",
    };
    const responded = rnd() < 0.62;
    if (!responded) {
      row.status = daysAgo > 4 ? "No response" : pick(["Link sent", "Reminder 1 sent"]);
      rows.push(row);
      continue;
    }
    const score = drawScore();
    const rated = new Date(sent.getTime() + Math.floor(rnd() * 30) * 3600000);
    Object.assign(row, { status: "Responded", score, ratedAt: rated.toISOString(), result: score <= 6 ? "Negative" : score <= 8 ? "Neutral" : "Positive" });
    if (rnd() < 0.14) {
      rows.push(row); // partial: score only
      continue;
    }
    const seg = segmentOf(score)!;
    const a: Answers = { nps: score };
    if (seg === "promoter") Object.assign(a, { loved: opt("loved"), occasion: opt("occasion"), source: opt("source") });
    if (seg === "passive") Object.assign(a, { make10: opt("make10"), courtesy: opt("courtesy"), occasion: opt("occasion") });
    if (seg === "detractor") Object.assign(a, { issue: opt("issue"), courtesy: pick(["poor", "fair", "good", "fair"] as const), callback: rnd() < 0.45 ? "yes" : "no" });
    if (a.occasion && a.occasion !== "none") a.timing = opt("timing");
    if (rnd() < 0.45) a.note = pick(NOTES);
    if (seg === "promoter" && a.note && rnd() < 0.5) a.consent = true;
    const legacy = legacySheetFields(row.ref, a);
    const legacyOnly = daysAgo > 90; // rows completed before the upgrade only have the summary string
    Object.assign(row, {
      remarks: legacySummary(a),
      occasion: legacy.occasion,
      timing: legacy.timing,
      review: legacy.review,
      callback: legacy.callback === "YES" ? "YES – call within 24h" : "",
      lead: legacy.occasion ? (/Wedding|Engagement/.test(legacy.occasion) || legacy.timing === "Within 1 month" ? "HOT 🔥" : "WARM") : "",
    });
    if (!legacyOnly) {
      const lbl = (q: keyof typeof OPTIONS, id?: string) => OPTIONS[q].find((o) => o.id === id)?.legacy ?? "";
      Object.assign(row, {
        loved: lbl("loved", a.loved), make10: lbl("make10", a.make10), issue: lbl("issue", a.issue), courtesy: lbl("courtesy", a.courtesy),
        occasionAnswer: lbl("occasion", a.occasion), source: lbl("source", a.source), customerNote: a.note ?? "", consent: a.consent ? "YES" : "", language: pick(["en", "en", "en", "hi", "gu", "mr"]),
        completedAt: new Date(rated.getTime() + 90000).toISOString(),
      });
    }
    if (legacy.callback === "YES") {
      row.callbackStatus = legacyOnly ? "" : pick(["Pending", "In progress", "Resolved"]);
    }
    rows.push(row);
  }

  // The new sheet only has rows for people who tapped a score (no "link sent" rows).
  return rows
    .filter((r) => r.score !== undefined && r.score !== null && r.score !== "")
    .map((r) => ({ version: 0, ...r, sentAt: null, status: r.completedAt || r.remarks ? "Completed" : "Partial" }));
}
