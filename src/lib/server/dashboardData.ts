import "server-only";
import { normalizeVisit, type VisitRecord } from "@/lib/analytics/normalize";
import { getRepository } from "./repository";

/**
 * One Apps Script read serves every dashboard view for CACHE_SECONDS, which keeps
 * Apps Script / Sheets quotas safe however many managers have the dashboard open.
 * Cached per server instance; a forced refresh is limited to one every 10 s.
 */
const CACHE_SECONDS = Math.max(15, Number(process.env.DASHBOARD_CACHE_SECONDS) || 60);

interface Snapshot {
  at: number;
  fetchedAt: string;
  records: VisitRecord[];
  source: "apps-script" | "mock";
}
let snapshot: Snapshot | null = null;
let inflight: Promise<Snapshot> | null = null;

export async function loadRecords(opts: { fresh?: boolean } = {}): Promise<Snapshot> {
  const age = snapshot ? Date.now() - snapshot.at : Infinity;
  if (snapshot && age < CACHE_SECONDS * 1000 && !(opts.fresh && age > 10_000)) return snapshot;
  if (!inflight) {
    const repo = getRepository();
    inflight = repo
      .dashboard()
      .then((d) => {
        snapshot = { at: Date.now(), fetchedAt: d.fetchedAt, records: d.rows.map(normalizeVisit), source: repo.kind };
        return snapshot;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function invalidateRecords() {
  snapshot = null;
}
