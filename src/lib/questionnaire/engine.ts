/**
 * Pure questionnaire engine — shared by the browser and the server so the
 * server re-validates exactly the branching the customer saw.
 *
 * Paths (identical to the original QUESTIONS array with its `skip` rules):
 *   promoter  (9–10): nps → loved → occasion → [timing] → source → note      (5 or 6)
 *   passive   (7–8) : nps → make10 → courtesy → occasion → [timing] → note   (5 or 6)
 *   detractor (0–6) : nps → issue → courtesy → callback → note               (5)
 * [timing] is shown only when an occasion other than "Nothing planned" is chosen.
 */
import {
  type Answers,
  type QuestionId,
  type ChoiceQuestionId,
  NOTE_MAX_LENGTH,
  isValidOption,
  legacyLabel,
  segmentOf,
} from "./definition";

const hasOccasion = (a: Answers) => !!a.occasion && a.occasion !== "none";

export function questionPath(a: Answers): QuestionId[] {
  const seg = segmentOf(a.nps);
  if (!seg) return ["nps"];
  if (seg === "promoter") return ["nps", "loved", "occasion", ...(hasOccasion(a) ? (["timing"] as const) : []), "source", "note"];
  if (seg === "passive") return ["nps", "make10", "courtesy", "occasion", ...(hasOccasion(a) ? (["timing"] as const) : []), "note"];
  return ["nps", "issue", "courtesy", "callback", "note"];
}

/** Removes every answer that is not on the current path (stale branch answers, timing after "Nothing planned", consent without a remark). */
export function pruneAnswers(a: Answers): Answers {
  const path = new Set(questionPath(a));
  const out: Answers = {};
  if (a.nps !== undefined && segmentOf(a.nps)) out.nps = a.nps;
  const keys: ChoiceQuestionId[] = ["loved", "make10", "issue", "courtesy", "occasion", "timing", "source", "callback"];
  for (const k of keys) {
    const v = a[k];
    if (v !== undefined && path.has(k) && isValidOption(k, v)) (out as Record<string, unknown>)[k] = v;
  }
  if (path.has("note") && typeof a.note === "string") {
    const note = a.note.slice(0, NOTE_MAX_LENGTH);
    if (note.trim()) out.note = note;
  }
  if (segmentOf(out.nps) === "promoter" && out.note && a.consent === true) out.consent = true;
  return out;
}

/** Applies one answer and prunes anything the change invalidated. */
export function applyAnswer<K extends keyof Answers>(a: Answers, key: K, value: Answers[K]): Answers {
  const next: Answers = { ...a, [key]: value };
  if (value === undefined) delete next[key];
  const pruned = pruneAnswers(next);
  // Draft state: keep the remark verbatim (even whitespace) while it is on the path,
  // and a promoter's consent tick before any words are typed. pruneAnswers() — used for
  // every submission — still drops consent without a remark.
  if (questionPath(pruned).includes("note") && typeof next.note === "string") pruned.note = next.note.slice(0, NOTE_MAX_LENGTH);
  if (segmentOf(pruned.nps) === "promoter" && next.consent === true) pruned.consent = true;
  return pruned;
}

export function nextQuestion(a: Answers, current: QuestionId): QuestionId | null {
  const path = questionPath(a);
  const i = path.indexOf(current);
  if (i === -1) return path[0] ?? null;
  return path[i + 1] ?? null;
}

export interface Progress {
  position: number;
  /** Lowest and highest possible question count given what is known so far. */
  totalMin: number;
  totalMax: number;
  /** Fraction completed *before* answering the current question (0–1). */
  fraction: number;
}

export function progressFor(a: Answers, current: QuestionId): Progress {
  const seg = segmentOf(a.nps);
  const path = questionPath(a);
  const position = Math.max(1, path.indexOf(current) + 1);
  let totalMin: number;
  let totalMax: number;
  if (!seg) {
    totalMin = 5; // detractor path / promoter & passive without an occasion
    totalMax = 6; // promoter & passive with an occasion
  } else if (seg === "detractor") {
    totalMin = totalMax = 5;
  } else if (a.occasion) {
    totalMin = totalMax = path.length;
  } else {
    totalMin = 5;
    totalMax = 6;
  }
  return { position, totalMin, totalMax, fraction: (position - 1) / totalMax };
}

export interface Completeness {
  ok: boolean;
  missing: QuestionId[];
}

/** Every question on the path is required except the optional remark. */
export function checkComplete(a: Answers): Completeness {
  const pruned = pruneAnswers(a);
  const missing = questionPath(pruned).filter((q) => q !== "note" && pruned[q as keyof Answers] === undefined);
  return { ok: missing.length === 0 && segmentOf(pruned.nps) !== null, missing };
}

/* ------------------------------------------------------------------------------------------ */
/* Legacy payloads — byte-compatible with what MK-Jewels-Feedback-FINAL.html sent              */
/* ------------------------------------------------------------------------------------------ */

export interface LegacySheetFields {
  ref: string;
  score: string;
  remarks: string;
  occasion: string;
  timing: string;
  review: string;
  callback: "YES" | "";
}

/** The pipe-joined summary the original wrote to "Customer Remarks" and the Form's improve field. */
export function legacySummary(a: Answers): string {
  const p = pruneAnswers(a);
  const occ = hasOccasion(p) ? legacyLabel("occasion", p.occasion) : "";
  const story = p.note?.trim() ?? "";
  const canShare = segmentOf(p.nps) === "promoter" && !!story && p.consent === true;
  return [
    p.loved && "Loved: " + legacyLabel("loved", p.loved),
    p.make10 && "To make it 10: " + legacyLabel("make10", p.make10),
    p.issue && "Issue: " + legacyLabel("issue", p.issue),
    p.callback && "Callback: " + (p.callback === "yes" ? "YES" : "No"),
    occ && "Occasion: " + occ + (p.timing ? " (" + legacyLabel("timing", p.timing) + ")" : ""),
    p.source && "Heard via: " + legacyLabel("source", p.source),
    story && "Note: " + story + (canShare ? " [OK to share]" : ""),
  ]
    .filter(Boolean)
    .join(" | ");
}

export function legacySheetFields(ref: string, a: Answers): LegacySheetFields {
  const p = pruneAnswers(a);
  const occ = hasOccasion(p) ? legacyLabel("occasion", p.occasion) : "";
  const story = p.note?.trim() ?? "";
  const canShare = segmentOf(p.nps) === "promoter" && !!story && p.consent === true;
  return {
    ref,
    score: String(p.nps ?? ""),
    remarks: legacySummary(p),
    occasion: occ,
    timing: occ ? legacyLabel("timing", p.timing) : "",
    review: canShare ? story : "",
    callback: p.callback === "yes" ? "YES" : "",
  };
}

/** Values for the original Google Form (entry ids live in server config). */
export interface LegacyFormFields {
  name: string;
  phone: string;
  exec?: string;
  courtesy?: string;
  recommend: "Yes" | "No";
  improve: string;
}

export function legacyFormFields(
  a: Answers,
  ctx: { ref?: string; name?: string; phone?: string; exec?: string },
): LegacyFormFields {
  const p = pruneAnswers(a);
  const summary = legacySummary(p);
  const out: LegacyFormFields = {
    name: ctx.name || "Walk-in customer",
    phone: ctx.phone || "Not provided",
    recommend: (p.nps ?? 0) >= 7 ? "Yes" : "No",
    improve: `[Score ${p.nps}/10]` + (ctx.ref ? ` [Ref ${ctx.ref}]` : "") + (summary ? " " + summary : ""),
  };
  if (ctx.exec) out.exec = ctx.exec;
  if (p.courtesy) out.courtesy = legacyLabel("courtesy", p.courtesy);
  return out;
}
