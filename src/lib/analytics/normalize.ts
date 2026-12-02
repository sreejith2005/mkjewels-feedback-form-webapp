import { OPTIONS, segmentOf, type ChoiceQuestionId, type Segment } from "@/lib/questionnaire/definition";
import { CALLBACK_STATUSES, type CallbackStatus, type RawVisit } from "@/lib/feedback/types";
import { isLang, type Lang } from "@/lib/i18n";

/**
 * Converts sheet rows into analysis records. Rows completed before the upgrade
 * only carry the original pipe-joined "Customer Remarks" summary; it is parsed
 * so historical answers still count. Courtesy was never written to the sheet by
 * the original page (only to the Google Form), so it is absent for those rows.
 */

export interface VisitRecord {
  kind: "visit" | "walkin";
  ref: string;
  name: string;
  phone: string;
  exec: string;
  store: string;
  status: string;
  sentAt: Date | null;
  ratedAt: Date | null;
  completedAt: Date | null;
  score: number | null;
  segment: Segment | null;
  completed: boolean;
  loved: string | null;
  make10: string | null;
  issue: string | null;
  courtesy: string | null;
  occasion: string | null;
  timing: string | null;
  source: string | null;
  callbackRequested: boolean;
  callbackStatus: CallbackStatus | null;
  callbackUpdatedAt: Date | null;
  callbackUpdatedBy: string;
  note: string;
  consent: boolean;
  language: Lang | null;
  lead: string;
  formMirror: string;
  /** Answers recovered from the legacy summary string rather than structured columns. */
  legacyParsed: boolean;
}

const date = (v: unknown): Date | null => {
  if (!v) return null;
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? null : d;
};

const idFor = (q: ChoiceQuestionId, label: string | undefined | null): string | null => {
  const l = (label ?? "").trim();
  if (!l) return null;
  return OPTIONS[q].find((o) => o.legacy.toLowerCase() === l.toLowerCase() || o.id === l)?.id ?? null;
};

export interface ParsedSummary {
  loved?: string;
  make10?: string;
  issue?: string;
  callback?: "YES" | "No";
  occasion?: string;
  timing?: string;
  source?: string;
  note?: string;
  shareable?: boolean;
}

/** Parses "Loved: X | Occasion: Y (T) | Heard via: Z | Note: free text [OK to share]". */
export function parseLegacySummary(summary: string | undefined | null): ParsedSummary {
  const out: ParsedSummary = {};
  let s = (summary ?? "").trim();
  if (!s) return out;
  // The note is always last and may itself contain " | ".
  const noteAt = s.startsWith("Note: ") ? 0 : s.indexOf(" | Note: ");
  if (noteAt >= 0) {
    let note = s.slice(noteAt === 0 ? 6 : noteAt + 9);
    if (note.endsWith(" [OK to share]")) {
      out.shareable = true;
      note = note.slice(0, -14);
    }
    out.note = note;
    s = noteAt === 0 ? "" : s.slice(0, noteAt);
  }
  for (const part of s.split(" | ")) {
    const [k, ...rest] = part.split(": ");
    const v = rest.join(": ").trim();
    if (!v) continue;
    if (k === "Loved") out.loved = v;
    else if (k === "To make it 10") out.make10 = v;
    else if (k === "Issue") out.issue = v;
    else if (k === "Callback") out.callback = v === "YES" ? "YES" : "No";
    else if (k === "Heard via") out.source = v;
    else if (k === "Occasion") {
      const m = /^(.*?)(?: \((.+)\))?$/.exec(v);
      out.occasion = m?.[1];
      if (m?.[2]) out.timing = m[2];
    }
  }
  return out;
}

export function normalizeVisit(r: RawVisit): VisitRecord {
  const scoreNum = r.score === null || r.score === undefined || r.score === "" ? null : Number(r.score);
  const score = scoreNum !== null && Number.isInteger(scoreNum) && scoreNum >= 0 && scoreNum <= 10 ? scoreNum : null;
  const p = parseLegacySummary(r.remarks);
  const structured = !!(r.loved || r.make10 || r.issue || r.courtesy || r.source || r.completedAt);
  const loved = idFor("loved", r.loved || p.loved);
  const make10 = idFor("make10", r.make10 || p.make10);
  const issue = idFor("issue", r.issue || p.issue);
  // "Occasion Answer" (new) includes "Nothing planned"; the original column leaves it blank.
  const occasion = idFor("occasion", r.occasionAnswer || r.occasion || p.occasion);
  const timing = occasion ? idFor("timing", r.timing || p.timing) : null;
  // Completion: new rows carry "Completed At"; legacy rows are complete when the
  // branch's first required answer is present (every path requires it).
  const completed = score !== null && (!!r.completedAt || !!(loved || make10 || issue));
  const callbackRequested = /^YES/i.test(r.callback ?? "") || p.callback === "YES";
  const cbStatus = CALLBACK_STATUSES.find((c) => c.toLowerCase() === (r.callbackStatus ?? "").trim().toLowerCase()) ?? null;
  return {
    kind: r.kind,
    ref: String(r.ref ?? ""),
    name: (r.name ?? "").trim(),
    phone: (r.phone ?? "").toString().trim(),
    exec: (r.exec ?? "").trim(),
    store: (r.store ?? "").trim(),
    status: (r.status ?? "").trim(),
    sentAt: date(r.sentAt),
    ratedAt: date(r.ratedAt),
    completedAt: date(r.completedAt),
    score,
    segment: segmentOf(score),
    completed,
    loved,
    make10,
    issue,
    courtesy: idFor("courtesy", r.courtesy),
    occasion,
    timing,
    source: idFor("source", r.source || p.source),
    callbackRequested,
    callbackStatus: callbackRequested ? (cbStatus ?? "Pending") : null,
    callbackUpdatedAt: date(r.callbackUpdatedAt),
    callbackUpdatedBy: (r.callbackUpdatedBy ?? "").trim(),
    note: (r.customerNote || p.note || "").trim(),
    consent: /^YES/i.test(r.consent ?? "") || (!!r.review && r.review.trim().length > 0) || p.shareable === true,
    language: isLang(r.language) ? r.language : null,
    lead: (r.lead ?? "").trim(),
    formMirror: (r.formMirror ?? "").trim(),
    legacyParsed: !structured && !!r.remarks,
  };
}
