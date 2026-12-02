import "server-only";
import { after } from "next/server";
import { scoreRequestSchema, submitRequestSchema, type ApiStatus } from "@/lib/feedback/schema";
import { type StructuredFields, type Target, UpstreamError } from "@/lib/feedback/types";
import type { Lang } from "@/lib/i18n";
import { type Answers, legacyLabel, segmentOf } from "@/lib/questionnaire/definition";
import { checkComplete, legacyFormFields, legacySheetFields, pruneAnswers } from "@/lib/questionnaire/engine";
import { ConfigError, getEnv } from "./env";
import { mirrorToGoogleForm } from "./formMirror";
import { log } from "./log";
import { getRepository } from "./repository";

export interface ServiceResult {
  http: number;
  body: { status: ApiStatus };
}

const res = (status: ApiStatus, http = 200): ServiceResult => ({ http, body: { status } });

export const CONSENT_SCOPE = "Remark with first name — MK Jewels may share (ticked by customer on feedback page)";

export function structuredFields(a: Answers, lang: Lang): StructuredFields {
  const p = pruneAnswers(a);
  const consent = segmentOf(p.nps) === "promoter" && !!p.note?.trim() && p.consent === true;
  return {
    loved: legacyLabel("loved", p.loved),
    make10: legacyLabel("make10", p.make10),
    issue: legacyLabel("issue", p.issue),
    courtesy: legacyLabel("courtesy", p.courtesy),
    occasion: legacyLabel("occasion", p.occasion),
    timing: legacyLabel("timing", p.timing),
    source: legacyLabel("source", p.source),
    callback: p.callback === "yes" ? "YES" : p.callback === "no" ? "No" : "",
    customerNote: p.note?.trim() ?? "",
    testimonialConsent: consent ? "YES" : "",
    consentScope: consent ? CONSENT_SCOPE : "",
    language: lang,
  };
}

function toTarget(v: { token?: string; submissionId?: string }): Target {
  return v.token ? { kind: "token", token: v.token } : { kind: "walkin", submissionId: v.submissionId! };
}

function failure(err: unknown, op: string): ServiceResult {
  if (err instanceof ConfigError) {
    log.error(`${op}.config_error`, err.message);
    return res("unavailable", 503);
  }
  if (err instanceof UpstreamError) return res("unavailable", 503);
  log.error(`${op}.unexpected`, (err as Error)?.message);
  return res("unavailable", 503);
}

export async function processScore(raw: unknown): Promise<ServiceResult> {
  const parsed = scoreRequestSchema.safeParse(raw);
  if (!parsed.success) return res("invalid", 400);
  const { score, seq, lang } = parsed.data;
  try {
    if (parsed.data.submissionId && !getEnv().walkInEnabled) return res("forbidden", 403);
    const out = await getRepository().recordScore({ target: toTarget(parsed.data), score, seq, lang });
    return res(out.status, out.status === "not_found" ? 404 : out.status === "expired" ? 410 : 200);
  } catch (err) {
    return failure(err, "score");
  }
}

export async function processSubmit(raw: unknown): Promise<ServiceResult> {
  const parsed = submitRequestSchema.safeParse(raw);
  if (!parsed.success) return res("invalid", 400);
  const { seq, lang } = parsed.data;
  // Re-derive the branch server-side: stale or hidden answers never reach the sheet.
  const answers = pruneAnswers(parsed.data.answers as Answers);
  if (!checkComplete(answers).ok) return res("incomplete", 422);

  try {
    const env = getEnv();
    if (parsed.data.submissionId && !env.walkInEnabled) return res("forbidden", 403);
    const target = toTarget(parsed.data);
    const repo = getRepository();
    const legacy = legacySheetFields("", answers);
    const { ref: _ref, ...legacyNoRef } = legacy;
    const out = await repo.submit({
      target,
      seq,
      lang,
      answers,
      structured: structuredFields(answers, lang),
      legacy: legacyNoRef,
      mirror: env.formMirror.enabled,
    });

    if (out.status === "completed" && out.firstCompletion && env.formMirror.enabled && out.mirrorContext) {
      const ctx = out.mirrorContext;
      // Runs after the customer already has their confirmation.
      after(async () => {
        const status = await mirrorToGoogleForm(
          legacyFormFields(answers, { ref: target.kind === "token" ? ctx.ref : undefined, name: ctx.name, phone: ctx.phone, exec: ctx.exec }),
        );
        try {
          await repo.recordMirror(ctx.ref, status);
        } catch (err) {
          log.error("form_mirror.record_failed", (err as Error).message);
        }
      });
    }
    if (out.status === "completed") return res("completed");
    return res(out.status, out.status === "not_found" ? 404 : out.status === "expired" ? 410 : 200);
  } catch (err) {
    return failure(err, "submit");
  }
}
