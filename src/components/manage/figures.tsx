import type { Breakdown, ScoreStats } from "@/lib/analytics/compute";
import { OPTIONS } from "@/lib/questionnaire/definition";
import s from "./manage.module.css";

/* Segment palette — diverging, validated (dataviz validator, ivory surface):
   detractor slate · passive neutral · promoter antique gold. Never red/green. */
export const SEG = { detractor: "#2C68A8", passive: "#BDB5A8", promoter: "#8E5F0C" } as const;

export const pct = (v: number | null | undefined, digits = 0) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(digits)}%`);
export const npsText = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${Math.round(v)}`);
export const optionLabel = (q: keyof typeof OPTIONS, id: string | null | undefined) => (id ? (OPTIONS[q].find((o) => o.id === id)?.legacy ?? id) : "—");

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className={s.legend} role="list">
      {items.map((i) => (
        <li key={i.label}>
          <span className={s.swatch} style={{ background: i.color }} aria-hidden="true" />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Tall segmented bar: one whole (all valid scores) split into the three NPS groups. */
export function SegmentBar({ stats }: { stats: ScoreStats }) {
  if (!stats.n) return <p className={s.empty}>No scores in this period.</p>;
  const parts = [
    { key: "detractor", label: "Detractors 0–6", count: stats.detractors, color: SEG.detractor, ink: "#ffffff" },
    { key: "passive", label: "Passives 7–8", count: stats.passives, color: SEG.passive, ink: "#1a1a1a" },
    { key: "promoter", label: "Promoters 9–10", count: stats.promoters, color: SEG.promoter, ink: "#ffffff" },
  ];
  return (
    <div>
      <div className={s.segBar} role="img" aria-label={parts.map((p) => `${p.label}: ${p.count} (${pct(p.count / stats.n)})`).join(", ")}>
        {parts.map((p) =>
          p.count ? (
            <div key={p.key} className={s.segPart} style={{ flexGrow: p.count, background: p.color, color: p.ink }} title={`${p.label}: ${p.count} of ${stats.n}`}>
              {p.count / stats.n >= 0.08 ? pct(p.count / stats.n) : ""}
            </div>
          ) : null,
        )}
      </div>
      <Legend items={parts.map((p) => ({ label: `${p.label} · ${p.count}`, color: p.color }))} />
    </div>
  );
}

/** Scores 0–10 as columns, coloured by NPS group, count on each cap. */
export function Distribution({ counts }: { counts: number[] }) {
  const max = Math.max(...counts, 1);
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return <p className={s.empty}>No scores in this period.</p>;
  return (
    <div>
      <div className={s.dist} role="img" aria-label={counts.map((c, i) => `${i}: ${c}`).join(", ")}>
        {counts.map((c, i) => (
          <div key={i} className={s.distCol} title={`Score ${i}: ${c} of ${total}`}>
            <span className={s.distVal}>{c || ""}</span>
            <span className={s.distBar} style={{ height: `calc((100% - 44px) * ${(c / max).toFixed(4)})`, background: i <= 6 ? SEG.detractor : i <= 8 ? SEG.passive : SEG.promoter }} />
            <span className={s.distKey}>{i}</span>
          </div>
        ))}
      </div>
      <Legend
        items={[
          { label: "Detractors 0–6", color: SEG.detractor },
          { label: "Passives 7–8", color: SEG.passive },
          { label: "Promoters 9–10", color: SEG.promoter },
        ]}
      />
    </div>
  );
}

/** Ranked answer shares for one question, with its own denominator stated. */
export function BreakdownBars({ data, caption }: { data: Breakdown; caption?: string }) {
  if (!data.denominator) return <p className={s.empty}>No completed answers in this period.</p>;
  const max = Math.max(...data.items.map((i) => i.count), 1);
  return (
    <div>
      <ul className={s.bars} role="list">
        {data.items.map((i) => (
          <li key={i.id} className={s.barRow} title={`${optionLabel(data.question, i.id)}: ${i.count} of ${data.denominator}`}>
            <span className={s.barLabel}>{optionLabel(data.question, i.id)}</span>
            <span className={s.barTrack}>
              <span className={s.barFill} style={{ width: `${(i.count / max) * 100}%` }} />
            </span>
            <span className={s.barValue}>
              {pct(i.share)} <span className={s.muted}>· {i.count}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className={s.note}>{caption ?? `Base: ${data.denominator} answer${data.denominator === 1 ? "" : "s"}.`}</p>
    </div>
  );
}

export function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "warn" }) {
  return (
    <div className={s.kpi} data-tone={tone}>
      <p className={s.kpiLabel}>{label}</p>
      <p className={s.kpiValue}>{value}</p>
      {sub && <p className={s.kpiSub}>{sub}</p>}
    </div>
  );
}
