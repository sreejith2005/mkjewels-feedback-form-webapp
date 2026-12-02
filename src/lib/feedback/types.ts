import type { Answers } from "@/lib/questionnaire/definition";
import type { LegacySheetFields } from "@/lib/questionnaire/engine";
import type { Lang } from "@/lib/i18n";

/** A personalised visit link (token) or an anonymous walk-in response (client-generated id). */
export type Target = { kind: "token"; token: string } | { kind: "walkin"; submissionId: string };

/** The minimum a customer's browser is allowed to know about their own visit. */
export interface VisitSession {
  firstName: string | null;
  store: string | null;
  state: "open" | "completed";
  /** Score already recorded (partial response) so a reopened link can resume. */
  score: number | null;
  version: number;
}

export type LookupResult = { status: "found"; visit: VisitSession } | { status: "not_found" } | { status: "expired" };

export interface ScoreInput {
  target: Target;
  score: number;
  seq: number;
  lang: Lang;
}
export type ScoreResult = { status: "saved" | "stale" | "already_submitted" | "not_found" | "expired" };

/** Structured answers in their original English wording — one sheet column each. */
export interface StructuredFields {
  loved: string;
  make10: string;
  issue: string;
  courtesy: string;
  occasion: string;
  timing: string;
  source: string;
  callback: "YES" | "No" | "";
  customerNote: string;
  testimonialConsent: "YES" | "";
  consentScope: string;
  language: Lang;
}

export interface SubmitInput {
  target: Target;
  seq: number;
  lang: Lang;
  answers: Answers;
  structured: StructuredFields;
  /** Original doPost fields (ref filled server-side by Apps Script). */
  legacy: Omit<LegacySheetFields, "ref">;
  /** Whether the server will mirror this response to the original Google Form. */
  mirror: boolean;
}

export interface MirrorContext {
  ref: string;
  name: string;
  phone: string;
  exec: string;
}

export type SubmitResult =
  | { status: "completed"; firstCompletion: boolean; mirrorContext?: MirrorContext }
  | { status: "already_submitted" | "not_found" | "expired" };

export type MirrorStatus = "OK" | `FAILED ${string}` | "SKIPPED";

/** Canonical record returned by the Apps Script `dashboard` action (and the mock). */
export interface RawVisit {
  kind: "visit" | "walkin";
  ref: string;
  name?: string;
  phone?: string;
  exec?: string;
  store?: string;
  status?: string;
  sentAt?: string | null;
  score?: number | string | null;
  ratedAt?: string | null;
  result?: string;
  alert?: string;
  remarks?: string;
  occasion?: string;
  /** Structured occasion answer incl. "Nothing planned" (new column). */
  occasionAnswer?: string;
  timing?: string;
  callback?: string;
  lead?: string;
  review?: string;
  loved?: string;
  make10?: string;
  issue?: string;
  courtesy?: string;
  source?: string;
  customerNote?: string;
  consent?: string;
  language?: string;
  completedAt?: string | null;
  callbackStatus?: string;
  callbackUpdatedAt?: string | null;
  callbackUpdatedBy?: string;
  formMirror?: string;
}

export type CallbackStatus = "Pending" | "In progress" | "Resolved";
export const CALLBACK_STATUSES: CallbackStatus[] = ["Pending", "In progress", "Resolved"];

export interface FeedbackRepository {
  readonly kind: "apps-script" | "mock";
  lookup(token: string): Promise<LookupResult>;
  recordScore(input: ScoreInput): Promise<ScoreResult>;
  submit(input: SubmitInput): Promise<SubmitResult>;
  recordMirror(ref: string, status: MirrorStatus): Promise<void>;
  dashboard(): Promise<{ rows: RawVisit[]; fetchedAt: string }>;
  updateCallback(input: { ref: string; status: CallbackStatus; user: string }): Promise<{ ok: boolean }>;
}

/** Network, auth or misconfiguration problem talking to the backend. Never treated as success. */
export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly code: "network" | "timeout" | "http" | "bad_response" | "unauthorised" | "config",
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}
