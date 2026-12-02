import { resolvePeriod, type Period } from "@/lib/analytics/dates";
import type { Filters } from "@/lib/analytics/compute";

export type SearchParams = Record<string, string | string[] | undefined>;

export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

export interface ManageQuery {
  period: Period;
  filters: Filters;
  range: string;
  from?: string;
  to?: string;
  fresh: boolean;
}

export function parseQuery(sp: SearchParams, now = new Date()): ManageQuery {
  const range = one(sp.range) ?? "30d";
  const from = one(sp.from);
  const to = one(sp.to);
  return {
    range,
    from,
    to,
    period: resolvePeriod(range, now, from, to),
    filters: { store: one(sp.store), exec: one(sp.exec) },
    fresh: one(sp.fresh) === "1",
  };
}

/** Rebuilds a query string keeping the current filters, with overrides. */
export function withQuery(sp: SearchParams, overrides: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const val = one(v);
    if (val && k !== "fresh" && k !== "page") q.set(k, val);
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined || v === "") q.delete(k);
    else q.set(k, v);
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
