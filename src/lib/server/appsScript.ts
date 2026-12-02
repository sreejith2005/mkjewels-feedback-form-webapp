import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import {
  type FeedbackRepository,
  type LookupResult,
  type MirrorStatus,
  type RawVisit,
  type ScoreInput,
  type ScoreResult,
  type SubmitInput,
  type SubmitResult,
  type CallbackStatus,
  UpstreamError,
} from "@/lib/feedback/types";
import { log } from "./log";

/**
 * Client for the upgraded Apps Script web app (apps-script/Code.gs, API v2).
 *
 * Envelope (POST, text/plain):
 *   { v: 2, action, ts, nonce, payload: "<json string>", sig: hex(HMAC-SHA256(secret, action.ts.nonce.payload)) }
 * Apps Script verifies the signature, a ±5 min clock window and a one-time nonce,
 * then answers { ok: true, data } or { ok: false, error }.
 *
 * Only a parsed { ok: true } counts as success — an opaque or non-JSON response
 * (e.g. a Google sign-in page after a bad deployment) is an UpstreamError.
 */

export function signEnvelope(secret: string, action: string, payload: unknown, now = Date.now(), nonce: string = randomUUID()) {
  const payloadJson = JSON.stringify(payload);
  const ts = String(now);
  const sig = createHmac("sha256", secret).update(`${action}.${ts}.${nonce}.${payloadJson}`, "utf8").digest("hex");
  return { v: 2, action, ts, nonce, payload: payloadJson, sig };
}

interface Options {
  url: string;
  secret: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class AppsScriptRepository implements FeedbackRepository {
  readonly kind = "apps-script" as const;
  constructor(private readonly opts: Options) {}

  private async call<T>(action: string, payload: unknown, { retries = 1 }: { retries?: number } = {}): Promise<T> {
    const doFetch = this.opts.fetchImpl ?? fetch;
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.opts.timeoutMs ?? 20000);
      try {
        // A fresh nonce per attempt; every action is idempotent (versioned / keyed), so a retry is safe.
        const body = JSON.stringify(signEnvelope(this.opts.secret, action, payload));
        const res = await doFetch(this.opts.url, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body,
          redirect: "follow", // Apps Script answers via a 302 to script.googleusercontent.com
          signal: ctrl.signal,
          cache: "no-store",
        });
        if (!res.ok) throw new UpstreamError(`Apps Script HTTP ${res.status}`, "http");
        const text = await res.text();
        let json: { ok?: boolean; data?: T; error?: string };
        try {
          json = JSON.parse(text);
        } catch {
          throw new UpstreamError("Apps Script returned a non-JSON response (check deployment access: 'Anyone').", "bad_response");
        }
        if (json.ok === true) return json.data as T;
        if (json.error === "unauthorised") throw new UpstreamError("Apps Script rejected the signature (check APPS_SCRIPT_SHARED_SECRET and clock).", "unauthorised");
        throw new UpstreamError(`Apps Script error: ${String(json.error ?? "unknown")}`, "bad_response");
      } catch (err) {
        lastErr =
          err instanceof UpstreamError
            ? err
            : new UpstreamError((err as Error)?.name === "AbortError" ? "Apps Script timed out" : "Apps Script unreachable", (err as Error)?.name === "AbortError" ? "timeout" : "network");
        const retryable = (lastErr as UpstreamError).code === "network" || (lastErr as UpstreamError).code === "timeout" || (lastErr as UpstreamError).code === "http";
        if (!retryable || attempt === retries) break;
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      } finally {
        clearTimeout(timer);
      }
    }
    log.error("apps_script.call_failed", { action, message: (lastErr as Error).message });
    throw lastErr;
  }

  lookup(token: string) {
    return this.call<LookupResult>("lookup", { token });
  }

  recordScore(input: ScoreInput) {
    return this.call<ScoreResult>("score", input);
  }

  submit(input: SubmitInput) {
    return this.call<SubmitResult>("submit", input);
  }

  async recordMirror(ref: string, status: MirrorStatus) {
    await this.call<unknown>("mirror", { ref, status });
  }

  dashboard() {
    return this.call<{ rows: RawVisit[]; fetchedAt: string }>("dashboard", {}, { retries: 1 });
  }

  updateCallback(input: { ref: string; status: CallbackStatus; user: string }) {
    return this.call<{ ok: boolean }>("callback", input);
  }
}
