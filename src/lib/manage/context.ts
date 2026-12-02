import "server-only";
import { requireUser, type ManagementUser } from "@/lib/auth/session";
import type { VisitRecord } from "@/lib/analytics/normalize";
import { ConfigError } from "@/lib/server/env";
import { loadRecords } from "@/lib/server/dashboardData";
import { log } from "@/lib/server/log";
import { parseQuery, type ManageQuery, type SearchParams } from "./filters";

export type ManageContext =
  | { ok: true; user: ManagementUser; q: ManageQuery; records: VisitRecord[]; source: "apps-script" | "mock"; fetchedAt: string; stores: string[]; execs: string[] }
  | { ok: false; user: ManagementUser; reason: "config" | "unavailable" };

export async function manageContext(sp: SearchParams): Promise<ManageContext> {
  const user = await requireUser();
  const q = parseQuery(sp);
  try {
    const snap = await loadRecords({ fresh: q.fresh });
    const uniq = (f: (r: VisitRecord) => string) => [...new Set(snap.records.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return { ok: true, user, q, records: snap.records, source: snap.source, fetchedAt: snap.fetchedAt, stores: uniq((r) => r.store), execs: uniq((r) => r.exec) };
  } catch (err) {
    log.error("manage.load_failed", (err as Error).message);
    return { ok: false, user, reason: err instanceof ConfigError ? "config" : "unavailable" };
  }
}
