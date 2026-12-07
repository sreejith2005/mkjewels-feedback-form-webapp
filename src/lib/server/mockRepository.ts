import "server-only";
import {
  type CallbackStatus,
  type FeedbackRepository,
  type MirrorStatus,
  type RawVisit,
  type ScoreInput,
  type ScoreResult,
  type SubmitInput,
  type SubmitResult,
} from "@/lib/feedback/types";
import { buildDemoRows } from "./mockData";

/**
 * LOCAL DEVELOPMENT ONLY. An in-memory stand-in for the Apps Script backend that
 * follows the same rules as apps-script/Code.gs (one row per ref or submission id,
 * versioned score writes, one completion per row). All data is synthetic and labelled as such in the UI.
 * getEnv() refuses DATA_SOURCE=mock in production.
 */

interface MockVisit extends RawVisit {
  version: number;
  submissionId?: string;
}

interface MockState {
  visits: MockVisit[];
}

const g = globalThis as unknown as { __mkMock?: MockState };

function state(): MockState {
  if (!g.__mkMock) g.__mkMock = { visits: buildDemoRows() as MockVisit[] };
  return g.__mkMock;
}

const resultFor = (s: number) => (s <= 6 ? "Negative" : s <= 8 ? "Neutral" : "Positive");

export class MockRepository implements FeedbackRepository {
  readonly kind = "mock" as const;

  private find(target: ScoreInput["target"]): MockVisit {
    const s = state();
    let v = s.visits.find((x) => (target.ref ? x.ref === target.ref : x.submissionId === target.submissionId)) ?? null;
    if (!v) {
      const c = target.customer;
      v = {
        kind: "visit",
        ref: target.ref ?? "W" + target.submissionId.replace(/-/g, "").slice(0, 9).toUpperCase(),
        submissionId: target.submissionId,
        version: 0,
        name: c.name,
        phone: c.phone,
        exec: c.exec,
        store: c.store,
        status: "Partial",
      };
      s.visits.push(v);
    }
    return v;
  }

  async recordScore(input: ScoreInput): Promise<ScoreResult> {
    await tick();
    const v = this.find(input.target);
    if (v.completedAt) return { status: "already_submitted" };
    if (input.seq <= v.version) return { status: "stale" };
    v.version = input.seq;
    if (!v.ratedAt) v.ratedAt = new Date().toISOString();
    v.score = input.score;
    v.result = resultFor(input.score);
    v.language = input.lang;
    return { status: "saved" };
  }

  async submit(input: SubmitInput): Promise<SubmitResult> {
    await tick();
    const v = this.find(input.target);
    if (v.completedAt) return { status: "already_submitted" };
    const score = Number(input.legacy.score);
    v.version = Math.max(v.version, input.seq);
    if (!v.ratedAt) v.ratedAt = new Date().toISOString();
    v.score = score;
    v.result = resultFor(score);
    v.status = "Completed";
    v.remarks = input.legacy.remarks;
    v.occasion = input.legacy.occasion;
    v.timing = input.legacy.timing;
    v.review = input.legacy.review;
    v.callback = input.legacy.callback === "YES" ? "YES" : "";
    const st = input.structured;
    Object.assign(v, {
      loved: st.loved, make10: st.make10, occasionAnswer: st.occasion, issue: st.issue, courtesy: st.courtesy, source: st.source,
      customerNote: st.customerNote, consent: st.testimonialConsent, language: st.language,
    });
    if (input.legacy.callback === "YES") v.callbackStatus = "Pending";
    v.completedAt = new Date().toISOString();
    v.formMirror = input.mirror ? "PENDING" : "";
    return { status: "completed", firstCompletion: true, ref: v.ref };
  }

  async recordMirror(ref: string, status: MirrorStatus) {
    const v = state().visits.find((x) => x.ref === ref);
    if (v) v.formMirror = status;
  }

  async dashboard() {
    await tick();
    // strip mock-only fields so the shape matches the Apps Script response
    const rows: RawVisit[] = state().visits.map(({ version: _v, submissionId: _s, ...rest }) => rest);
    return { rows, fetchedAt: new Date().toISOString() };
  }

  async updateCallback(input: { ref: string; status: CallbackStatus; user: string }) {
    const v = state().visits.find((x) => x.ref === input.ref);
    if (!v || !v.callback) return { ok: false };
    v.callbackStatus = input.status;
    v.callbackUpdatedAt = new Date().toISOString();
    v.callbackUpdatedBy = input.user;
    return { ok: true };
  }
}

/** Simulates network latency so loading states are visible in development. */
const tick = () => new Promise((r) => setTimeout(r, 120));
