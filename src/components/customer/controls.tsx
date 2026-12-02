"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { format, type Dictionary } from "@/lib/i18n";
import { NOTE_MAX_LENGTH, OPTIONS, type ChoiceQuestionId } from "@/lib/questionnaire/definition";
import { COURTESY_EMOJI, NPS_EMOJI, OPTION_EMOJI, TILE_LAYOUT, npsTone } from "./emoji";
import s from "./classic.module.css";

/**
 * Radio-group keyboard model (WAI-ARIA APG): Tab enters the group on the
 * selected item, arrow keys move focus only, Enter/Space select.
 */
function useRoving(count: number) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    let next = -1;
    if (delta) next = (i + delta + count) % count;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = count - 1;
    if (next >= 0) {
      e.preventDefault();
      refs.current[next]?.focus();
    }
  };
  return { refs, onKeyDown };
}

interface PickProps<V> {
  value: V | undefined;
  onPick: (v: V) => void;
  disabled?: boolean;
  t: Dictionary;
  labelledBy: string;
}

/* ------------------------------------------------------------------ NPS 0–10 */

export function NpsScale({ value, onPick, disabled, t, labelledBy }: PickProps<number>) {
  const { refs, onKeyDown } = useRoving(11);
  const focusIndex = value ?? 0;
  const anchorsId = useId();
  return (
    <div>
      <div role="radiogroup" aria-labelledby={labelledBy} aria-describedby={anchorsId} className={`${s.scale} ${s.scale11}`}>
        {Array.from({ length: 11 }, (_, n) => (
          <button
            key={n}
            ref={(el) => {
              refs.current[n] = el;
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={format(t.scale.valueLabel, { n })}
            tabIndex={n === focusIndex ? 0 : -1}
            className={s.scaleBtn}
            data-tone={npsTone(n)}
            disabled={disabled}
            onClick={() => onPick(n)}
            onKeyDown={(e) => onKeyDown(e, n)}
          >
            <span className={s.emo} aria-hidden="true">
              {NPS_EMOJI[n]}
            </span>
            <span className={s.num}>{n}</span>
          </button>
        ))}
      </div>
      <div className={s.legend} id={anchorsId}>
        <span>{t.scale.low}</span>
        <span>{t.scale.high}</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- tap tiles */

export function ChoiceList({ q, value, onPick, disabled, t, labelledBy }: PickProps<string> & { q: ChoiceQuestionId }) {
  const options = OPTIONS[q];
  const { refs, onKeyDown } = useRoving(options.length);
  const labels = t.options[q] as Record<string, string>;
  const emoji = OPTION_EMOJI[q];
  const layout = TILE_LAYOUT[q] ?? { cols: 2 };
  const selectedIndex = options.findIndex((o) => o.id === value);
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={`${s.tiles} ${layout.small ? s.small : ""}`}
      style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}
    >
      {options.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          tabIndex={i === (selectedIndex >= 0 ? selectedIndex : 0) ? 0 : -1}
          className={s.tile}
          disabled={disabled}
          onClick={() => onPick(o.id)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {emoji?.[o.id] && (
            <span className={s.ic} aria-hidden="true">
              {emoji[o.id]}
            </span>
          )}
          <span>{labels[o.id]}</span>
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------- courtesy scale */

export function CourtesyScale({ value, onPick, disabled, t, labelledBy }: PickProps<string>) {
  const options = OPTIONS.courtesy;
  const { refs, onKeyDown } = useRoving(options.length);
  const selectedIndex = options.findIndex((o) => o.id === value);
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={`${s.scale} ${s.scale5}`}>
      {options.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          tabIndex={i === (selectedIndex >= 0 ? selectedIndex : 0) ? 0 : -1}
          className={s.scaleBtn}
          disabled={disabled}
          onClick={() => onPick(o.id)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          <span className={s.emo} aria-hidden="true">
            {COURTESY_EMOJI[o.id]}
          </span>
          <span className={s.txt}>{(t.options.courtesy as Record<string, string>)[o.id]}</span>
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------- remarks */

export function RemarksStep({
  value,
  onChange,
  showConsent,
  consent,
  onConsent,
  onSubmit,
  onSkip,
  busy,
  t,
  labelledBy,
}: {
  value: string;
  onChange: (v: string) => void;
  showConsent: boolean;
  consent: boolean;
  onConsent: (v: boolean) => void;
  onSubmit: () => void;
  onSkip: () => void;
  busy: boolean;
  t: Dictionary;
  labelledBy: string;
}) {
  const consentId = useId();
  const hasText = value.trim().length > 0;
  return (
    <div>
      <textarea
        className={s.textarea}
        aria-labelledby={labelledBy}
        placeholder={t.questions.notePlaceholder}
        value={value}
        maxLength={NOTE_MAX_LENGTH}
        rows={4}
        onChange={(e) => onChange(e.target.value)}
        disabled={busy}
      />
      {showConsent && (
        <label className={s.consent} htmlFor={consentId} data-disabled={!hasText || undefined}>
          <input id={consentId} type="checkbox" checked={consent && hasText} disabled={!hasText || busy} onChange={(e) => onConsent(e.target.checked)} />
          <span>
            {t.consent.label}
            <span className={s.consentDetail}>{t.consent.detail}</span>
          </span>
        </label>
      )}
      <button type="button" className={s.btn} onClick={onSubmit} disabled={busy}>
        {t.actions.submit}
      </button>
      <button type="button" className={s.link} onClick={onSkip} disabled={busy}>
        {t.actions.skipSubmit}
      </button>
    </div>
  );
}
