/**
 * Canonical questionnaire definition.
 *
 * Source of truth: the ACTIVE `QUESTIONS` array in
 * reference/MK-Jewels-Feedback-FINAL.html (lines 198–236). Order, branching,
 * options and NPS thresholds are reproduced exactly. Dormant question types in
 * that file ('exec', 'remarks', 'details', the `five` scale) are intentionally
 * NOT activated — see docs/REFERENCE_AUDIT.md §4.
 *
 * IDs are stable machine values. `legacy` holds the exact English value the
 * original page sent to Google Sheets / Google Forms, so downstream reports,
 * formulas and the Apps Script lead logic keep working unchanged.
 */

export type Segment = "promoter" | "passive" | "detractor";

/** Original thresholds: 9–10 promoter ('P'), 7–8 passive ('N'), 0–6 detractor ('D'). */
export function segmentOf(score: number | undefined | null): Segment | null {
  if (score === undefined || score === null || !Number.isInteger(score) || score < 0 || score > 10) return null;
  if (score >= 9) return "promoter";
  if (score >= 7) return "passive";
  return "detractor";
}

export interface OptionDef<V extends string = string> {
  id: V;
  /** Exact English value used by the original page (Sheets + Forms compatible). */
  legacy: string;
}

const opts = <V extends string>(list: ReadonlyArray<readonly [V, string]>): OptionDef<V>[] =>
  list.map(([id, legacy]) => ({ id, legacy }));

export const LOVED = opts([
  ["designs", "Designs & collection"],
  ["staff", "Staff & service"],
  ["value", "Price & value"],
  ["trust", "Trust & purity"],
] as const);

export const MAKE10 = opts([
  ["more_designs", "More design options"],
  ["pricing", "Better pricing / offers"],
  ["faster", "Faster service"],
  ["attention", "More personal attention"],
] as const);

export const ISSUE = opts([
  ["staff_behaviour", "Staff behaviour"],
  ["design_not_found", "Didn't find the right design"],
  ["pricing", "Pricing / making charges"],
  ["waiting", "Long waiting time"],
  ["billing", "Billing / exchange issue"],
  ["quality", "Quality / purity concern"],
] as const);

export const COURTESY = opts([
  ["poor", "Poor"],
  ["fair", "Fair"],
  ["good", "Good"],
  ["very_good", "Very good"],
  ["excellent", "Excellent"],
] as const);

export const OCCASION = opts([
  ["wedding", "Wedding in family"],
  ["engagement", "Engagement"],
  ["anniversary", "Anniversary"],
  ["birthday", "Birthday"],
  ["festival", "Festival"],
  ["none", "Nothing planned"],
] as const);

export const TIMING = opts([
  ["within_1_month", "Within 1 month"],
  ["1_3_months", "1–3 months"], // en dash, exactly as the original (Apps Script lead logic matches it)
  ["3_6_months", "3–6 months"],
] as const);

export const SOURCE = opts([
  ["friends_family", "Friends / family"],
  ["instagram", "Instagram"],
  ["google", "Google"],
  ["walked_past", "Walked past store"],
  ["ads", "Ads / hoardings"],
  ["existing_customer", "Existing customer"],
] as const);

export const CALLBACK = opts([
  ["yes", "Yes, please reach out"],
  ["no", "No, thank you"],
] as const);

export type LovedId = (typeof LOVED)[number]["id"];
export type Make10Id = (typeof MAKE10)[number]["id"];
export type IssueId = (typeof ISSUE)[number]["id"];
export type CourtesyId = (typeof COURTESY)[number]["id"];
export type OccasionId = (typeof OCCASION)[number]["id"];
export type TimingId = (typeof TIMING)[number]["id"];
export type SourceId = (typeof SOURCE)[number]["id"];
export type CallbackId = (typeof CALLBACK)[number]["id"];

export type QuestionId = "nps" | "loved" | "make10" | "issue" | "courtesy" | "occasion" | "timing" | "source" | "callback" | "note";
export type ChoiceQuestionId = Exclude<QuestionId, "nps" | "note">;

export const OPTIONS: Record<ChoiceQuestionId, OptionDef[]> = {
  loved: LOVED,
  make10: MAKE10,
  issue: ISSUE,
  courtesy: COURTESY,
  occasion: OCCASION,
  timing: TIMING,
  source: SOURCE,
  callback: CALLBACK,
};

export type QuestionKind = "nps" | "choice" | "scale" | "text";

export const KIND: Record<QuestionId, QuestionKind> = {
  nps: "nps",
  loved: "choice",
  make10: "choice",
  issue: "choice",
  courtesy: "scale",
  occasion: "choice",
  timing: "choice",
  source: "choice",
  callback: "choice",
  note: "text",
};

export interface Answers {
  nps?: number;
  loved?: LovedId;
  make10?: Make10Id;
  issue?: IssueId;
  courtesy?: CourtesyId;
  occasion?: OccasionId;
  timing?: TimingId;
  source?: SourceId;
  callback?: CallbackId;
  /** Free-text remark, kept in the customer's own language. */
  note?: string;
  /** Testimonial-sharing consent (promoters only). Explicit opt-in; undefined = not given. */
  consent?: boolean;
}

export const NOTE_MAX_LENGTH = 1000;

export function legacyLabel(q: ChoiceQuestionId, id: string | undefined): string {
  if (!id) return "";
  return OPTIONS[q].find((o) => o.id === id)?.legacy ?? "";
}

export function isValidOption(q: ChoiceQuestionId, id: unknown): boolean {
  return typeof id === "string" && OPTIONS[q].some((o) => o.id === id);
}
