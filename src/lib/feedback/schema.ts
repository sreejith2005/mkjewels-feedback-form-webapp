import { z } from "zod";
import { LANGS } from "@/lib/i18n";
import { NOTE_MAX_LENGTH, OPTIONS, type ChoiceQuestionId } from "@/lib/questionnaire/definition";

/** Opaque tokens (new) are 22-char base64url; legacy Feedback IDs are "MK" + 8 hex. */
export const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const submissionIdSchema = z.uuid();

const optionEnum = (q: ChoiceQuestionId) => z.enum(OPTIONS[q].map((o) => o.id) as [string, ...string[]]);

export const answersSchema = z
  .object({
    nps: z.number().int().min(0).max(10),
    loved: optionEnum("loved").optional(),
    make10: optionEnum("make10").optional(),
    issue: optionEnum("issue").optional(),
    courtesy: optionEnum("courtesy").optional(),
    occasion: optionEnum("occasion").optional(),
    timing: optionEnum("timing").optional(),
    source: optionEnum("source").optional(),
    callback: optionEnum("callback").optional(),
    note: z.string().max(NOTE_MAX_LENGTH).optional(),
    consent: z.boolean().optional(),
  })
  .strict();

const targetFields = {
  token: tokenSchema.optional(),
  submissionId: submissionIdSchema.optional(),
  /** Client-side monotonic sequence (ms timestamp based) — later writes win, late arrivals are ignored. */
  seq: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  lang: z.enum(LANGS),
};

const exactlyOneTarget = (v: { token?: string; submissionId?: string }) => !!v.token !== !!v.submissionId;

export const scoreRequestSchema = z
  .object({ ...targetFields, score: z.number().int().min(0).max(10) })
  .strict()
  .refine(exactlyOneTarget, "Provide exactly one of token or submissionId");

export const submitRequestSchema = z
  .object({ ...targetFields, answers: answersSchema })
  .strict()
  .refine(exactlyOneTarget, "Provide exactly one of token or submissionId");

export type ScoreRequest = z.infer<typeof scoreRequestSchema>;
export type SubmitRequest = z.infer<typeof submitRequestSchema>;

/** Response statuses the customer page understands. */
export type ApiStatus =
  | "saved"
  | "stale"
  | "completed"
  | "already_submitted"
  | "not_found"
  | "expired"
  | "invalid"
  | "incomplete"
  | "rate_limited"
  | "unavailable"
  | "forbidden";
