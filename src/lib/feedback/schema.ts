import { z } from "zod";
import { LANGS } from "@/lib/i18n";
import { NOTE_MAX_LENGTH, OPTIONS, type ChoiceQuestionId } from "@/lib/questionnaire/definition";

/** Reference from the link (?t=), e.g. a visit or bill number. Optional. */
export const refSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const submissionIdSchema = z.uuid();

/** Customer details as they arrived in the link; cleaned again on the server. */
export const customerSchema = z
  .object({
    name: z.string().max(120),
    phone: z.string().max(24),
    exec: z.string().max(120),
    store: z.string().max(80),
  })
  .strict();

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
  submissionId: submissionIdSchema,
  ref: refSchema.optional(),
  customer: customerSchema,
  /** Client-side monotonic sequence (ms timestamp based) — later writes win, late arrivals are ignored. */
  seq: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  lang: z.enum(LANGS),
};

export const scoreRequestSchema = z.object({ ...targetFields, score: z.number().int().min(0).max(10) }).strict();

export const submitRequestSchema = z.object({ ...targetFields, answers: answersSchema }).strict();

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
