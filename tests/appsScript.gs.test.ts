/**
 * Runs apps-script/Code.gs against an in-memory imitation of the Google services it
 * uses (SpreadsheetApp, LockService, CacheService, …) and real signed requests from
 * the web app's own client code. Real Google behaviour can still differ; this checks
 * the script's own logic.
 */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { signEnvelope } from "@/lib/server/appsScript";

const SECRET = "s".repeat(40);

/* ------------------------------------------------------------- fake sheets */
class FakeRange {
  constructor(private sh: FakeSheet, private r: number, private c: number, private nr: number, private nc: number) {}
  getValues() {
    return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.sh.get(this.r + i, this.c + j)));
  }
  setValues(v: unknown[][]) {
    v.forEach((row, i) => row.forEach((x, j) => this.sh.set(this.r + i, this.c + j, x)));
    return this;
  }
  setValue(x: unknown) {
    this.sh.set(this.r, this.c, x);
    return this;
  }
  getValue() {
    return this.sh.get(this.r, this.c);
  }
  createTextFinder(text: string) {
    const { sh, r, c, nr } = this;
    const finder = {
      matchEntireCell: () => finder,
      findNext: () => {
        for (let i = 0; i < nr; i++) if (String(sh.get(r + i, c)) === text) return { getRow: () => r + i };
        return null;
      },
    };
    return finder;
  }
  setBackground() { return this; }
  setFontColor() { return this; }
  setFontWeight() { return this; }
  setNumberFormat() { return this; }
}
class FakeSheet {
  cells = new Map<string, unknown>();
  constructor(public name: string) {}
  get(r: number, c: number) {
    return this.cells.has(`${r},${c}`) ? this.cells.get(`${r},${c}`) : "";
  }
  set(r: number, c: number, v: unknown) {
    this.cells.set(`${r},${c}`, v);
  }
  getName() { return this.name; }
  getLastRow() { let m = 0; for (const k of this.cells.keys()) m = Math.max(m, Number(k.split(",")[0])); return m; }
  getLastColumn() { let m = 0; for (const k of this.cells.keys()) m = Math.max(m, Number(k.split(",")[1])); return m; }
  getMaxRows() { return 1000; }
  getRange(r: number, c: number, nr = 1, nc = 1) { return new FakeRange(this, r, c, nr, nc); }
  appendRow(row: unknown[]) { const r = this.getLastRow() + 1; row.forEach((v, j) => this.set(r, j + 1, v)); }
  setFrozenRows() {}
  setColumnWidth() {}
}

function loadScript() {
  const sheets: FakeSheet[] = [new FakeSheet("Sheet1")];
  const ss = {
    getSheetByName: (n: string) => sheets.find((s) => s.name === n) ?? null,
    insertSheet: (n: string) => { const s = new FakeSheet(n); sheets.push(s); return s; },
    getSheets: () => [...sheets],
    deleteSheet: (s: FakeSheet) => sheets.splice(sheets.indexOf(s), 1),
  };
  const cache = new Map<string, string>();
  const ctx: Record<string, unknown> = {
    console,
    SpreadsheetApp: { getActive: () => ss },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => cache.get(k) ?? null, put: (k: string, v: string) => cache.set(k, v) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => (k === "API_SHARED_SECRET" ? SECRET : null) }) },
    ContentService: { createTextOutput: (t: string) => ({ text: t, setMimeType() { return this; } }), MimeType: { JSON: "json" } },
    Utilities: {
      Charset: { UTF_8: "utf8" },
      computeHmacSha256Signature: (msg: string, key: string) => [...createHmac("sha256", key).update(msg, "utf8").digest()].map((b) => (b > 127 ? b - 256 : b)),
      getUuid: () => crypto.randomUUID(),
      formatDate: () => "01-Jan 10:00",
    },
  };
  runInNewContext(readFileSync("apps-script/Code.gs", "utf8"), ctx);
  const call = (action: string, payload: unknown, secret = SECRET) => {
    const out = (ctx.doPost as (e: unknown) => { text: string })({ postData: { contents: JSON.stringify(signEnvelope(secret, action, payload)) } });
    return JSON.parse(out.text);
  };
  return { call, sheets, ss };
}

const target = (extra: Record<string, unknown> = {}) => ({
  submissionId: crypto.randomUUID(),
  ref: null,
  customer: { name: "Priya Shah", phone: "9876543210", exec: "Asha", store: "Bandra" },
  ...extra,
});
const structured = { loved: "Staff & service", make10: "", issue: "", courtesy: "", occasion: "Wedding in family", timing: "1–3 months", source: "Instagram", callback: "", customerNote: "Lovely", testimonialConsent: "YES", consentScope: "x", language: "en" };
const legacy = { score: "10", remarks: "Loved: Staff & service | Note: Lovely [OK to share]", occasion: "Wedding in family", timing: "1–3 months", review: "Lovely", callback: "" };

describe("apps-script/Code.gs", () => {
  it("creates the Responses tab with headers on the first request and removes the empty Sheet1", () => {
    const { call, ss } = loadScript();
    expect(call("score", { target: target(), score: 9, seq: 1, lang: "en" })).toEqual({ ok: true, data: { status: "saved" } });
    const sh = ss.getSheetByName("Responses")!;
    expect(sh.getRange(1, 1, 1, 6).getValues()[0]).toEqual(["Response ID", "Ref", "Date", "Customer Name", "Phone", "Sales Executive"]);
    expect(ss.getSheetByName("Sheet1")).toBeNull();
    const row = sh.getRange(2, 1, 1, 12).getValues()[0]!;
    expect(row.slice(3, 10)).toEqual(["Priya Shah", "9876543210", "Asha", "Bandra", 9, "Positive", "Partial"]);
  });

  it("rejects requests without the right secret", () => {
    const { call } = loadScript();
    expect(call("score", { target: target(), score: 9, seq: 1, lang: "en" }, "w".repeat(40))).toEqual({ ok: false, error: "unauthorised" });
  });

  it("updates the same row when the score changes, ignores late older requests, then completes once", () => {
    const { call, ss } = loadScript();
    const t = target({ ref: "BILL42" });
    call("score", { target: t, score: 3, seq: 10, lang: "en" });
    expect(call("score", { target: t, score: 9, seq: 5, lang: "en" }).data.status).toBe("stale");
    call("score", { target: t, score: 10, seq: 20, lang: "hi" });
    const done = call("submit", { target: { ...t, submissionId: crypto.randomUUID() }, seq: 30, lang: "hi", structured, legacy, mirror: false });
    expect(done.data).toMatchObject({ status: "completed", firstCompletion: true });
    expect(call("submit", { target: t, seq: 31, lang: "hi", structured, legacy, mirror: false }).data.status).toBe("already_submitted");
    const sh = ss.getSheetByName("Responses")!;
    expect(sh.getLastRow()).toBe(2);
    const dash = call("dashboard", {}).data.rows;
    expect(dash).toHaveLength(1);
    expect(dash[0]).toMatchObject({ score: 10, result: "Positive", status: "Completed", lead: "HOT", consent: "YES", language: "hi", occasion: "Wedding in family", remarks: legacy.remarks });
  });

  it("stores free text safely (no formulas) and records callbacks with a log", () => {
    const { call, ss } = loadScript();
    const t = target();
    const res = call("submit", {
      target: t,
      seq: 1,
      lang: "en",
      structured: { ...structured, loved: "", issue: "Long waiting time", callback: "YES", customerNote: "=HYPERLINK(\"x\")", testimonialConsent: "" },
      legacy: { ...legacy, score: "2", callback: "YES", remarks: "=bad" },
      mirror: false,
    });
    const id = res.data.ref;
    const row = call("dashboard", {}).data.rows[0];
    expect(row.customerNote.startsWith("'=")).toBe(true);
    expect(row.remarks).toBe("'=bad");
    expect(row).toMatchObject({ callback: "YES", callbackStatus: "Pending", result: "Negative" });
    expect(call("callback", { ref: id, status: "Resolved", user: "manager@example.com" }).data).toEqual({ ok: true });
    expect(call("dashboard", {}).data.rows[0]).toMatchObject({ callbackStatus: "Resolved", callbackUpdatedBy: "manager@example.com" });
    expect(ss.getSheetByName("Callback Log")!.getLastRow()).toBe(2);
  });
});
