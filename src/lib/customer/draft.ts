import type { Answers, QuestionId } from "@/lib/questionnaire/definition";

/**
 * In-progress answers kept in localStorage so a refresh, a closed tab or a lost
 * connection never loses work. This is convenience only — duplicate protection
 * lives on the server. No name or phone number is stored; the reference is
 * hashed for the key. Cleared as soon as the submission is acknowledged.
 */
export interface Draft {
  answers: Answers;
  current: QuestionId;
  history: QuestionId[];
  seq: number;
  submissionId?: string;
  savedAt: number;
}

const PREFIX = "mk_fb_draft:";
const MAX_AGE = 14 * 86400000;

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export const draftKey = (ref: string | null) => PREFIX + (ref ? hash(ref) : "visit");

/** Like the original page: remembers a finished response per reference so reopening the link shows the thank-you. */
const DONE = "mk_fb_";
export function loadDone(ref: string | null): number | null {
  if (!ref) return null;
  try {
    const v = localStorage.getItem(DONE + ref);
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}
export function saveDone(ref: string | null, score: number) {
  try {
    if (ref) localStorage.setItem(DONE + ref, String(score));
  } catch {
    /* ignore */
  }
}
export function clearAllDone() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(DONE))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export function loadDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (!d || typeof d !== "object" || Date.now() - d.savedAt > MAX_AGE) {
      localStorage.removeItem(key);
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(key: string, d: Omit<Draft, "savedAt">) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    /* private mode / quota — the experience still works */
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
