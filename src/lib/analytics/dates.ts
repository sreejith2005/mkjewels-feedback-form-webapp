/**
 * Reporting periods in Asia/Kolkata. India has no daylight saving, so IST is a
 * fixed UTC+05:30 offset; sheet timestamps arrive as UTC ISO strings.
 */
export const IST_OFFSET_MS = 330 * 60 * 1000;

export type Preset = "today" | "7d" | "30d" | "month" | "prev-month" | "custom" | "all";
export const PRESETS: { id: Preset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "month", label: "This month" },
  { id: "prev-month", label: "Previous month" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
];

export interface Period {
  preset: Preset;
  /** Inclusive start (UTC instant of IST midnight); null = unbounded. */
  start: Date | null;
  /** Exclusive end; null = unbounded. */
  end: Date | null;
  label: string;
  days: number | null;
}

/** IST calendar parts for an instant. */
export function istParts(d: Date) {
  const s = new Date(d.getTime() + IST_OFFSET_MS);
  return { y: s.getUTCFullYear(), m: s.getUTCMonth(), d: s.getUTCDate(), dow: s.getUTCDay() };
}

/** UTC instant of IST midnight for the given IST calendar date. */
export function istMidnight(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d) - IST_OFFSET_MS);
}

export function istDayKey(d: Date): string {
  const p = istParts(d);
  return `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(d);

function parseDay(s: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  return m ? istMidnight(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

export function resolvePeriod(preset: string | undefined, now: Date, from?: string, to?: string): Period {
  const p = istParts(now);
  const today = istMidnight(p.y, p.m, p.d);
  const DAY = 86400000;
  const mk = (id: Preset, start: Date | null, end: Date | null): Period => ({
    preset: id,
    start,
    end,
    days: start && end ? Math.round((end.getTime() - start.getTime()) / DAY) : null,
    label: start && end ? `${fmt(start)} – ${fmt(new Date(end.getTime() - 1))}` : "All time",
  });
  switch (preset) {
    case "today":
      return mk("today", today, new Date(today.getTime() + DAY));
    case "7d":
      return mk("7d", new Date(today.getTime() - 6 * DAY), new Date(today.getTime() + DAY));
    case "month":
      return mk("month", istMidnight(p.y, p.m, 1), new Date(today.getTime() + DAY));
    case "prev-month":
      return mk("prev-month", istMidnight(p.y, p.m - 1, 1), istMidnight(p.y, p.m, 1));
    case "all":
      return mk("all", null, null);
    case "custom": {
      const a = parseDay(from);
      const b = parseDay(to);
      if (a && b && a <= b) return mk("custom", a, new Date(b.getTime() + DAY));
      return mk("30d", new Date(today.getTime() - 29 * DAY), new Date(today.getTime() + DAY));
    }
    case "30d":
    default:
      return mk("30d", new Date(today.getTime() - 29 * DAY), new Date(today.getTime() + DAY));
  }
}

export function inPeriod(d: Date | null, period: Period): boolean {
  if (!d) return false;
  if (period.start && d < period.start) return false;
  if (period.end && d >= period.end) return false;
  return true;
}

export type Grain = "day" | "week" | "month";

export function grainFor(period: Period, spanDays: number): Grain {
  const days = period.days ?? spanDays;
  return days <= 31 ? "day" : days <= 140 ? "week" : "month";
}

/** Bucket key + label for an instant at a grain (weeks start Monday, IST). */
export function bucketOf(d: Date, grain: Grain): { key: string; label: string; start: Date } {
  const p = istParts(d);
  if (grain === "month") {
    const start = istMidnight(p.y, p.m, 1);
    return { key: `${p.y}-${String(p.m + 1).padStart(2, "0")}`, start, label: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short", year: "2-digit" }).format(start) };
  }
  let start = istMidnight(p.y, p.m, p.d);
  if (grain === "week") start = new Date(start.getTime() - ((p.dow + 6) % 7) * 86400000);
  return { key: istDayKey(start), start, label: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(start) };
}
