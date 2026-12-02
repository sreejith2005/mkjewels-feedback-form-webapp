import "server-only";
import type { LegacyFormFields } from "@/lib/questionnaire/engine";
import type { MirrorStatus } from "@/lib/feedback/types";
import { getEnv } from "./env";
import { log } from "./log";

/**
 * Secondary write to the ORIGINAL Google Form, preserving its response sheet for
 * existing reports. Sent server-side so the real HTTP status is visible (the old
 * page used `no-cors` and could never tell). A failure here never affects the
 * customer: the primary Sheets write has already succeeded, and the outcome is
 * recorded in the visit row's "Form Mirror" column for reconciliation.
 */
export async function mirrorToGoogleForm(fields: LegacyFormFields, fetchImpl: typeof fetch = fetch): Promise<MirrorStatus> {
  const env = getEnv();
  if (!env.formMirror.enabled) return "SKIPPED";
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) {
    const entry = env.formMirror.entries[k];
    if (entry && v) body.append(entry, String(v));
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetchImpl(env.formMirror.actionUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: ctrl.signal,
      redirect: "follow",
    });
    if (res.ok) return "OK";
    log.warn("form_mirror.http_error", { status: res.status });
    return `FAILED HTTP ${res.status}`;
  } catch (err) {
    log.warn("form_mirror.network_error", { message: (err as Error).message });
    return "FAILED network";
  } finally {
    clearTimeout(timer);
  }
}
