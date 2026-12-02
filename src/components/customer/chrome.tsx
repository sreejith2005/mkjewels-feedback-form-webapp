"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DICTIONARIES, LANGS, format, type Dictionary, type Lang } from "@/lib/i18n";
import type { Progress as ProgressInfo } from "@/lib/questionnaire/engine";
import s from "./classic.module.css";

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
  return (
    <div className={s.prog}>
      <button type="button" className={s.back} onClick={onBack} disabled={!canGoBack} aria-hidden={!canGoBack || undefined} tabIndex={canGoBack ? 0 : -1}>
        ← {t.nav.back}
      </button>
      <div
        className={s.bar}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
        aria-valuetext={label}
      >
        <i style={{ width: `${fraction * 100}%` }} />
      </div>
      <span className={s.count} aria-hidden="true">
        {format(t.nav.progressShort, { n: position, total: totalMax })}
      </span>
    </div>
  );
}

/* ------------------------------------------------------- language menu */

export function LanguageMenu({ lang, onChange, t }: { lang: Lang; onChange: (l: Lang) => void; t: Dictionary }) {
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
    <div className={s.lang} ref={wrap}>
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
        <h2>{t.privacy.title}</h2>
        <p>{t.privacy.p1}</p>
        <p>{t.privacy.p2}</p>
        <p>{t.privacy.p3}</p>
        <p>{t.privacy.p4}</p>
      </div>
    </details>
  );
}
