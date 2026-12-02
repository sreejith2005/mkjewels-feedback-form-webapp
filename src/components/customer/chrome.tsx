"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { DICTIONARIES, LANGS, format, type Dictionary, type Lang } from "@/lib/i18n";
import type { Progress as ProgressInfo } from "@/lib/questionnaire/engine";
import { BackArrow } from "./icons";
import logoInk from "../../../public/brand/mk-jewels-ink.png";
import logoGold from "../../../public/brand/mk-jewels-gold.png";
import s from "./app.module.css";

/* ------------------------------------------------------------------ logo */

/** Official mark (from the supplied logo sheet). Always above the fold, so loaded eagerly. */
export function Logo({ tone, height, alt }: { tone: "ink" | "gold"; height: number; alt: string }) {
  const src = tone === "gold" ? logoGold : logoInk;
  const width = Math.round((src.width / src.height) * height);
  return <Image src={src} alt={alt} width={width} height={height} loading="eager" className={s.logoImg} />;
}

/* -------------------------------------------------------------- progress */

export function ProgressBar({
  progress,
  canGoBack,
  onBack,
  t,
}: {
  progress: ProgressInfo;
  canGoBack: boolean;
  onBack: () => void;
  t: Dictionary;
}) {
  const { position, totalMin, totalMax, fraction } = progress;
  const exact = totalMin === totalMax;
  const label = exact ? format(t.nav.progress, { n: position, total: totalMax }) : format(t.nav.progressRange, { n: position, min: totalMin, max: totalMax });
  const visible = exact ? `${position} / ${totalMax}` : `${position} / ${totalMin}–${totalMax}`;
  return (
    <div className={s.progress}>
      <button type="button" className={s.back} onClick={onBack} disabled={!canGoBack} aria-hidden={!canGoBack || undefined} tabIndex={canGoBack ? 0 : -1}>
        <BackArrow />
        <span>{t.nav.back}</span>
      </button>
      <div
        className={s.track}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
        aria-valuetext={label}
      >
        <span className={s.trackFill} style={{ transform: `scaleX(${Math.max(fraction, 0.0001)})` }} />
        <span className={s.trackGem} style={{ left: `${fraction * 100}%` }} />
      </div>
      <span className={s.count} aria-hidden="true">
        {visible}
      </span>
    </div>
  );
}

/* ------------------------------------------------------- language menu */

export function LanguageMenu({ lang, onChange, t, tone = "ink" }: { lang: Lang; onChange: (l: Lang) => void; t: Dictionary; tone?: "ink" | "ivory" }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        wrap.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={s.lang} ref={wrap} data-tone={tone}>
      <button
        type="button"
        className={s.langButton}
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${t.language.label}: ${DICTIONARIES[lang].meta.name}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span lang={DICTIONARIES[lang].meta.htmlLang}>{DICTIONARIES[lang].meta.name}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M2 3.5 5 6.5 8 3.5" />
        </svg>
      </button>
      <ul id={listId} className={s.langList} hidden={!open} role="list">
        {LANGS.map((l) => (
          <li key={l}>
            <button
              type="button"
              lang={DICTIONARIES[l].meta.htmlLang}
              aria-current={l === lang || undefined}
              className={s.langOption}
              onClick={() => {
                onChange(l);
                setOpen(false);
              }}
            >
              {DICTIONARIES[l].meta.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- privacy */

export function PrivacyNote({ t }: { t: Dictionary }) {
  return (
    <details className={s.privacy}>
      <summary>{t.privacy.link}</summary>
      <div className={s.privacyBody}>
        <h2 className={s.privacyTitle}>{t.privacy.title}</h2>
        <p>{t.privacy.p1}</p>
        <p>{t.privacy.p2}</p>
        <p>{t.privacy.p3}</p>
        <p>{t.privacy.p4}</p>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------ ornaments */

/** A hairline brilliant-cut outline that draws itself once — used only at completion. */
export function DiamondMark({ calm = false }: { calm?: boolean }) {
  if (calm) {
    return (
      <svg className={s.mark} width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <circle className={s.markStroke} cx="28" cy="28" r="22" pathLength={1} />
      </svg>
    );
  }
  return (
    <svg className={s.mark} width="64" height="56" viewBox="0 0 64 56" fill="none" aria-hidden="true">
      <path className={s.markStroke} pathLength={1} d="M14 6h36l10 13-28 31L4 19z" />
      <path className={s.markStroke} data-delay="1" pathLength={1} d="M4 19h56M24 6l-6 13 14 31 14-31-6-13" />
    </svg>
  );
}
