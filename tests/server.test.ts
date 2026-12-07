import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void fn() }));

import { safeCell, toCsv } from "@/lib/analytics/csv";
import { scoreRequestSchema, submitRequestSchema } from "@/lib/feedback/schema";
import { signEnvelope, AppsScriptRepository } from "@/lib/server/appsScript";
import { ConfigError, getEnv, parseAllowlist, resetEnvCache } from "@/lib/server/env";
import { processScore, processSubmit } from "@/lib/server/feedbackService";
import { cleanCustomer, cleanPhone } from "@/lib/feedback/customer";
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
type MockVisit = { ref: string; submissionId?: string; name?: string; phone?: string; exec?: string; loved?: string; source?: string; issue?: string };
const CUSTOMER = { name: "Test Customer", phone: "+91 98765 43210", exec: "Test Exec", store: "Bandra" };
const visit = (extra: Record<string, unknown> = {}) => ({ submissionId: crypto.randomUUID(), customer: CUSTOMER, lang: "en", ...extra });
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
    expect(getEnv().formMirror.enabled).toBe(false); // Google Form copy is opt-in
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
    await expect(mk('{"ok":true,"data":{"status":"saved"}}').recordScore({ target: { submissionId: "x", ref: null, customer: { name: "", phone: "", exec: "", store: "" } }, score: 9, seq: 1, lang: "en" })).resolves.toEqual({
      status: "saved",
    });
    await expect(mk("<html>Sign in</html>").dashboard()).rejects.toThrow(/non-JSON/);
    await expect(mk('{"ok":false,"error":"unauthorised"}').dashboard()).rejects.toThrow(/signature/);
    await expect(mk("oops", 500).dashboard()).rejects.toThrow(/HTTP 500/);
  });
});

describe("request validation", () => {
  const base = { seq: 1, lang: "en", submissionId: crypto.randomUUID(), customer: CUSTOMER };
  it("accepts the link format and rejects unknown fields, bad refs and bad scores", () => {
    expect(scoreRequestSchema.safeParse({ ...base, score: 9 }).success).toBe(true);
    expect(scoreRequestSchema.safeParse({ ...base, ref: "MK1A2B3C4D", score: 9 }).success).toBe(true);
    expect(scoreRequestSchema.safeParse({ ...base, score: 9, admin: true }).success).toBe(false);
    expect(scoreRequestSchema.safeParse({ ...base, ref: "<script>", score: 9 }).success).toBe(false);
    expect(scoreRequestSchema.safeParse({ ...base, score: 11 }).success).toBe(false);
    expect(scoreRequestSchema.safeParse({ ...base, submissionId: "not-a-uuid", score: 9 }).success).toBe(false);
  });
  it("rejects option ids that do not exist and over-long notes", () => {
    expect(submitRequestSchema.safeParse({ ...base, answers: { nps: 9, loved: "free-gold" } }).success).toBe(false);
    expect(submitRequestSchema.safeParse({ ...base, answers: { nps: 9, note: "x".repeat(1001) } }).success).toBe(false);
  });
});

describe("customer details from the link", () => {
  it("cleans name, phone and executive", () => {
    expect(cleanPhone("+91 98765-43210")).toBe("9876543210");
    expect(cleanPhone("09876543210")).toBe("9876543210");
    expect(cleanPhone("12345")).toBe("");
    expect(cleanCustomer({ name: "  Priya   <b>Shah</b> ", phone: "98765 43210", exec: "Asha", store: "Bandra" })).toEqual({
      name: "Priya b Shah /b",
      phone: "9876543210",
      exec: "Asha",
      store: "Bandra",
    });
  });
  it("drops an executive that is not on the configured staff list (like the original page)", () => {
    expect(cleanCustomer({ exec: "asha" }, ["Asha", "Ravi"]).exec).toBe("Asha");
    expect(cleanCustomer({ exec: "Someone Else" }, ["Asha", "Ravi"]).exec).toBe("");
  });
});

describe("feedback service (mock backend)", () => {
  beforeEach(() => {
    setEnv({ NODE_ENV: "test", DATA_SOURCE: "mock" });
    (globalThis as { __mkMock?: unknown }).__mkMock = undefined;
  });

  it("creates the row on the first tap with the link details, and ignores a late older request", async () => {
    const v = visit({ ref: "REF001" });
    expect((await processScore({ ...v, score: 4, seq: 200 })).body.status).toBe("saved");
    expect((await processScore({ ...v, score: 10, seq: 100 })).body.status).toBe("stale");
    const row = mockVisits().find((x) => x.ref === "REF001")!;
    expect(row).toMatchObject({ name: "Test Customer", phone: "9876543210", exec: "Test Exec" });
  });
  it("refuses an incomplete submission and strips answers from another branch", async () => {
    const v = visit({ ref: "REF002" });
    expect((await processSubmit({ ...v, seq: 300, answers: { nps: 3 } })).http).toBe(422);
    const ok = await processSubmit({
      ...v,
      seq: 301,
      answers: { nps: 3, issue: "waiting", courtesy: "fair", callback: "no", loved: "staff", source: "instagram", note: "" },
    });
    expect(ok.body.status).toBe("completed");
    const row = mockVisits().find((x) => x.ref === "REF002")!;
    expect(row.issue).toBeTruthy();
    expect(row.loved ?? "").toBe("");
    expect(row.source ?? "").toBe("");
  });
  it("accepts one completion per reference, even from another device", async () => {
    const answers = { nps: 10, loved: "staff", occasion: "none", source: "friends_family" };
    expect((await processSubmit({ ...visit({ ref: "REF003" }), seq: 400, answers })).body.status).toBe("completed");
    expect((await processSubmit({ ...visit({ ref: "REF003" }), seq: 401, answers })).body.status).toBe("already_submitted");
    expect((await processScore({ ...visit({ ref: "REF003" }), score: 2, seq: 402 })).body.status).toBe("already_submitted");
  });
  it("keeps one row per browser submission when the link has no reference", async () => {
    const v = visit();
    await processScore({ ...v, score: 8, seq: 1 });
    await processScore({ ...v, score: 9, seq: 2 });
    expect(mockVisits().filter((x) => x.submissionId === v.submissionId)).toHaveLength(1);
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
