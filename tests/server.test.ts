import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void fn() }));

import { safeCell, toCsv } from "@/lib/analytics/csv";
import { scoreRequestSchema, submitRequestSchema } from "@/lib/feedback/schema";
import { signEnvelope, AppsScriptRepository } from "@/lib/server/appsScript";
import { ConfigError, getEnv, parseAllowlist, resetEnvCache } from "@/lib/server/env";
import { processScore, processSubmit } from "@/lib/server/feedbackService";
import { redact } from "@/lib/server/log";
import { rateLimit } from "@/lib/server/rateLimit";

const ORIGINAL_ENV = { ...process.env };
function setEnv(vars: Record<string, string | undefined>) {
  for (const k of Object.keys(process.env)) if (!(k in ORIGINAL_ENV)) delete process.env[k];
  Object.assign(process.env, ORIGINAL_ENV);
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetEnvCache();
}
const GOOD_URL = "https://script.google.com/macros/s/AKfycbTEST_123-abc/exec";
const SECRET = "x".repeat(40);
type MockVisit = { ref: string; submissionId?: string; loved?: string; source?: string; issue?: string };
const mockVisits = () => (globalThis as unknown as { __mkMock: { visits: MockVisit[] } }).__mkMock.visits;

describe("environment validation", () => {
  afterEach(() => setEnv({}));

  it("refuses mock data in production", () => {
    setEnv({ NODE_ENV: "production", DATA_SOURCE: "mock" });
    expect(() => getEnv()).toThrow(ConfigError);
  });
  it("allows mock only on a non-production Vercel deployment when explicitly enabled", () => {
    setEnv({ NODE_ENV: "production", DATA_SOURCE: "mock", ALLOW_MOCK_DATA: "true", VERCEL_ENV: "preview" });
    expect(getEnv().dataSource).toBe("mock");
    setEnv({ NODE_ENV: "production", DATA_SOURCE: "mock", ALLOW_MOCK_DATA: "true", VERCEL_ENV: "production" });
    expect(() => getEnv()).toThrow(ConfigError);
  });
  it("defaults to Apps Script in production and validates its URL and secret", () => {
    setEnv({ NODE_ENV: "production", DATA_SOURCE: undefined, APPS_SCRIPT_URL: "https://evil.example.com/exec", APPS_SCRIPT_SHARED_SECRET: SECRET });
    expect(() => getEnv()).toThrow(/APPS_SCRIPT_URL/);
    setEnv({ NODE_ENV: "production", DATA_SOURCE: undefined, APPS_SCRIPT_URL: GOOD_URL, APPS_SCRIPT_SHARED_SECRET: "short" });
    expect(() => getEnv()).toThrow(/SECRET/);
    setEnv({ NODE_ENV: "production", DATA_SOURCE: undefined, APPS_SCRIPT_URL: GOOD_URL, APPS_SCRIPT_SHARED_SECRET: SECRET, DEV_AUTH_EMAIL: undefined });
    expect(getEnv().formMirror.enabled).toBe(true);
  });
  it("refuses the development sign-in in production", () => {
    setEnv({ NODE_ENV: "production", DATA_SOURCE: undefined, APPS_SCRIPT_URL: GOOD_URL, APPS_SCRIPT_SHARED_SECRET: SECRET, DEV_AUTH_EMAIL: "a@b.co" });
    expect(() => getEnv()).toThrow(/DEV_AUTH_EMAIL/);
  });
  it("parses the allowlist with roles, case-insensitively, ignoring junk", () => {
    const m = parseAllowlist("Owner@Example.com, viewer@example.com:viewer, not-an-email");
    expect([...m]).toEqual([
      ["owner@example.com", "manager"],
      ["viewer@example.com", "viewer"],
    ]);
  });
});

describe("Apps Script envelope", () => {
  it("signs action.ts.nonce.payload with HMAC-SHA256", () => {
    const env = signEnvelope(SECRET, "score", { a: 1 }, 1700000000000, "n-1");
    const expected = createHmac("sha256", SECRET).update('score.1700000000000.n-1.{"a":1}').digest("hex");
    expect(env).toMatchObject({ v: 2, action: "score", ts: "1700000000000", nonce: "n-1", payload: '{"a":1}', sig: expected });
  });
  it("treats only a parsed {ok:true} as success", async () => {
    const mk = (body: string, status = 200) =>
      new AppsScriptRepository({ url: GOOD_URL, secret: SECRET, fetchImpl: (async () => new Response(body, { status })) as typeof fetch });
    await expect(mk('{"ok":true,"data":{"status":"saved"}}').recordScore({ target: { kind: "token", token: "abcdefgh" }, score: 9, seq: 1, lang: "en" })).resolves.toEqual({
      status: "saved",
    });
    await expect(mk("<html>Sign in</html>").lookup("abcdefgh")).rejects.toThrow(/non-JSON/);
    await expect(mk('{"ok":false,"error":"unauthorised"}').lookup("abcdefgh")).rejects.toThrow(/signature/);
    await expect(mk("oops", 500).lookup("abcdefgh")).rejects.toThrow(/HTTP 500/);
  });
});

describe("request validation", () => {
  const base = { seq: 1, lang: "en" };
  it("rejects unknown fields (e.g. a tampered executive), bad tokens and two targets", () => {
    expect(scoreRequestSchema.safeParse({ ...base, token: "abcdefgh", score: 9 }).success).toBe(true);
    expect(scoreRequestSchema.safeParse({ ...base, token: "abcdefgh", score: 9, exec: "Someone" }).success).toBe(false);
    expect(scoreRequestSchema.safeParse({ ...base, token: "<script>", score: 9 }).success).toBe(false);
    expect(scoreRequestSchema.safeParse({ ...base, token: "abcdefgh", score: 11 }).success).toBe(false);
    expect(scoreRequestSchema.safeParse({ ...base, token: "abcdefgh", submissionId: crypto.randomUUID(), score: 9 }).success).toBe(false);
  });
  it("rejects option ids that do not exist and over-long notes", () => {
    expect(submitRequestSchema.safeParse({ ...base, token: "abcdefgh", answers: { nps: 9, loved: "free-gold" } }).success).toBe(false);
    expect(submitRequestSchema.safeParse({ ...base, token: "abcdefgh", answers: { nps: 9, note: "x".repeat(1001) } }).success).toBe(false);
  });
});

describe("feedback service (mock backend)", () => {
  beforeEach(() => {
    setEnv({ NODE_ENV: "test", DATA_SOURCE: "mock" });
    (globalThis as { __mkMock?: unknown }).__mkMock = undefined;
  });

  it("records a score immediately and ignores a late, older request", async () => {
    expect((await processScore({ token: "demo-welcome", score: 4, seq: 200, lang: "en" })).body.status).toBe("saved");
    expect((await processScore({ token: "demo-welcome", score: 10, seq: 100, lang: "en" })).body.status).toBe("stale");
  });
  it("refuses an incomplete submission and strips answers from another branch", async () => {
    expect((await processSubmit({ token: "demo-welcome", seq: 300, lang: "en", answers: { nps: 3 } })).http).toBe(422);
    const ok = await processSubmit({
      token: "demo-welcome",
      seq: 301,
      lang: "en",
      answers: { nps: 3, issue: "waiting", courtesy: "fair", callback: "no", loved: "staff", source: "instagram", note: "" },
    });
    expect(ok.body.status).toBe("completed");
    const row = mockVisits().find((v) => v.ref === "MKDEMO0001")!;
    expect(row.issue).toBeTruthy();
    expect(row.loved ?? "").toBe("");
    expect(row.source ?? "").toBe("");
  });
  it("accepts one completion per visit", async () => {
    const body = { token: "demo-welcome", seq: 400, lang: "en", answers: { nps: 10, loved: "staff", occasion: "none", source: "friends_family" } };
    expect((await processSubmit(body)).body.status).toBe("completed");
    expect((await processSubmit({ ...body, seq: 401 })).body.status).toBe("already_submitted");
    expect((await processScore({ token: "demo-welcome", score: 2, seq: 402, lang: "en" })).body.status).toBe("already_submitted");
  });
  it("is idempotent for walk-ins keyed by submission id", async () => {
    const submissionId = crypto.randomUUID();
    await processScore({ submissionId, score: 8, seq: 1, lang: "hi" });
    await processScore({ submissionId, score: 9, seq: 2, lang: "hi" });
    expect(mockVisits().filter((v) => v.submissionId === submissionId)).toHaveLength(1);
  });
  it("returns not_found for unknown tokens without leaking detail", async () => {
    const r = await processScore({ token: "unknown-token-123", score: 5, seq: 1, lang: "en" });
    expect(r.http).toBe(404);
    expect(Object.keys(r.body)).toEqual(["status"]);
  });
  it("refuses walk-ins when they are disabled", async () => {
    setEnv({ NODE_ENV: "test", DATA_SOURCE: "mock", WALKIN_ENABLED: "false" });
    expect((await processScore({ submissionId: crypto.randomUUID(), score: 8, seq: 1, lang: "en" })).http).toBe(403);
  });
});

describe("CSV export safety", () => {
  it("neutralises spreadsheet formulas", () => {
    for (const v of ['=HYPERLINK("x")', "+1", "-2+3", "@SUM(A1)", "\tx", "\rx"]) expect(safeCell(v).startsWith(`"'`)).toBe(true);
    expect(safeCell('He said "hi"')).toBe('"He said ""hi"""');
  });
  it("writes a BOM and CRLF rows", () => {
    expect(toCsv(["a"], [["b"]])).toBe('﻿"a"\r\n"b"\r\n');
  });
});

describe("logging and rate limiting", () => {
  it("redacts phone numbers, e-mails and tokens", () => {
    const out = redact("call 98765 43210 or a.b@example.com, t=Zx9_abcdEFGHijklMNOPqr");
    expect(out).not.toMatch(/98765|example\.com|Zx9_abcd/);
  });
  it("limits per key within a window", () => {
    const k = "test-" + Math.random();
    expect(rateLimit(k, 2, 1000, 0).ok).toBe(true);
    expect(rateLimit(k, 2, 1000, 10).ok).toBe(true);
    expect(rateLimit(k, 2, 1000, 20).ok).toBe(false);
    expect(rateLimit(k, 2, 1000, 1500).ok).toBe(true);
  });
});
