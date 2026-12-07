import type { ApiStatus } from "@/lib/feedback/schema";
import type { Answers } from "@/lib/questionnaire/definition";
import type { Lang } from "@/lib/i18n";

import type { Customer } from "@/lib/feedback/types";

export type Identity = { submissionId: string; ref?: string; customer: Customer };
export type ClientStatus = ApiStatus | "offline";

async function post(path: string, body: unknown): Promise<ClientStatus> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
      keepalive: true, // lets the score request finish if the customer closes the tab right after tapping
    });
    const json = (await res.json().catch(() => null)) as { status?: ApiStatus } | null;
    if (json?.status) return json.status;
    return res.status >= 500 ? "unavailable" : "invalid";
  } catch {
    return typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "unavailable";
  }
}

export const sendScore = (id: Identity, score: number, seq: number, lang: Lang) => post("/api/feedback/score", { ...id, score, seq, lang });

export const sendSubmission = (id: Identity, answers: Answers, seq: number, lang: Lang) => post("/api/feedback/submit", { ...id, answers, seq, lang });

/** Monotonic sequence: wall-clock ms, never repeating, never going backwards. */
export function nextSeq(last: number): number {
  return Math.max(Date.now(), last + 1);
}
