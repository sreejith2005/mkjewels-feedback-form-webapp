"use client";

import { useId, useState } from "react";
import s from "./manage.module.css";

export interface TrendDatum {
  label: string;
  value: number | null;
  n: number;
}

/**
 * Single-series line (NPS or volume) with a crosshair tooltip. One axis only.
 * Points from fewer than `minN` responses are drawn hollow and flagged.
 */
export function TrendChart({ data, kind, minN = 5, title }: { data: TrendDatum[]; kind: "nps" | "count"; minN?: number; title: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const descId = useId();
  const W = 720;
  const H = 240;
  const pad = { l: 44, r: 16, t: 16, b: 34 };
  const vals = data.map((d) => d.value).filter((v): v is number => v !== null);
  if (!vals.length) return <p className={s.empty}>No responses in this period.</p>;

  let lo: number;
  let hi: number;
  if (kind === "nps") {
    lo = Math.max(-100, Math.floor((Math.min(...vals, 0) - 10) / 20) * 20);
    hi = Math.min(100, Math.ceil((Math.max(...vals) + 10) / 20) * 20);
  } else {
    lo = 0;
    const max = Math.max(...vals, 1);
    const step = max <= 5 ? 1 : max <= 20 ? 5 : max <= 50 ? 10 : max <= 200 ? 50 : 100;
    hi = Math.ceil(max / step) * step;
  }
  const ticks: number[] = [];
  const tickStep = kind === "nps" ? (hi - lo > 100 ? 50 : 20) : Math.max(1, (hi - lo) / 4);
  for (let v = lo; v <= hi + 1e-9; v += tickStep) ticks.push(Math.round(v));

  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (i: number) => pad.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const pts = data.map((d, i) => (d.value === null ? null : ([x(i), y(d.value)] as const)));
  const path = pts.reduce((acc, p, i) => (p ? acc + (acc && pts[i - 1] ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1) : acc), "");
  const labelEvery = Math.ceil(data.length / 8);
  const fmt = (v: number) => (kind === "nps" ? (v > 0 ? `+${v}` : `${v}`) : `${v}`);
  const h = hover !== null ? data[hover] : null;

  return (
    <figure className={s.chart}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.chartSvg}
        role="img"
        aria-label={title}
        aria-describedby={descId}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          data.forEach((_, i) => {
            if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
          });
          setHover(best);
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className={t === 0 && kind === "nps" ? s.axisZero : s.grid} />
            <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className={s.tick}>
              {fmt(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          i % labelEvery === 0 || i === data.length - 1 ? (
            <text key={d.label + i} x={x(i)} y={H - 10} textAnchor="middle" className={s.tick}>
              {d.label}
            </text>
          ) : null,
        )}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} className={s.crosshair} />}
        <path d={path} className={s.line} />
        {pts.map((p, i) =>
          p ? <circle key={i} cx={p[0]} cy={p[1]} r={4} className={data[i]!.n < minN ? s.dotHollow : s.dot} /> : null,
        )}
        {(() => {
          const lastI = pts.length - 1;
          const last = pts[lastI];
          return last ? (
            <text x={last[0]} y={last[1] - 12} textAnchor="end" className={s.endLabel}>
              {fmt(data[lastI]!.value!)}
            </text>
          ) : null;
        })()}
      </svg>
      {h && (
        <div className={s.tooltip} style={{ left: `${(x(hover!) / W) * 100}%` }} role="status">
          <strong>{h.label}</strong>
          <span>
            {kind === "nps" ? "NPS " : ""}
            {h.value === null ? "—" : fmt(h.value)}
          </span>
          <span className={s.muted}>
            n = {h.n}
            {h.n < minN ? " · small sample" : ""}
          </span>
        </div>
      )}
      <figcaption id={descId} className="visually-hidden">
        {data.map((d) => `${d.label}: ${d.value === null ? "no data" : fmt(d.value)} (n=${d.n})`).join("; ")}
      </figcaption>
    </figure>
  );
}
