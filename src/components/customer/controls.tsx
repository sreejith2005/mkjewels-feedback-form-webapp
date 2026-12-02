"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { format, type Dictionary } from "@/lib/i18n";
import { NOTE_MAX_LENGTH, OPTIONS, type ChoiceQuestionId } from "@/lib/questionnaire/definition";
import { Icon, NpsFace, OPTION_ICON } from "./icons";
import s from "./question.module.css";

/**
 * Radio-group keyboard model (WAI-ARIA APG): Tab enters the group on the
 * selected item, arrow keys MOVE FOCUS only (so nothing auto-advances by
 * accident), Enter/Space select.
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
    <div className={s.npsWrap}>
      <div role="radiogroup" aria-labelledby={labelledBy} aria-describedby={anchorsId} className={s.nps}>
        {Array.from({ length: 11 }, (_, n) => {
          const selected = value === n;
          return (
            <button
              key={n}
              ref={(el) => {
                refs.current[n] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={format(t.scale.valueLabel, { n })}
              tabIndex={n === focusIndex ? 0 : -1}
              className={s.npsCell}
              data-selected={selected || undefined}
              data-row={n <= 5 ? "a" : "b"}
              disabled={disabled}
              onClick={() => onPick(n)}
              onKeyDown={(e) => onKeyDown(e, n)}
            >
              <span className={s.npsFace}>
                <NpsFace score={n} />
              </span>
              <span className={s.npsNum}>{n}</span>
            </button>
          );
        })}
      </div>
      <div className={s.anchors} id={anchorsId}>
        <span>
          <span className={s.anchorNum} aria-hidden="true">0</span> {t.scale.low}
        </span>
        <span>
          {t.scale.high} <span className={s.anchorNum} aria-hidden="true">10</span>
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ choice list */

export function ChoiceList({ q, value, onPick, disabled, t, labelledBy }: PickProps<string> & { q: ChoiceQuestionId }) {
  const options = OPTIONS[q];
  const { refs, onKeyDown } = useRoving(options.length);
  const labels = t.options[q] as Record<string, string>;
  const icons = OPTION_ICON[q];
  const selectedIndex = options.findIndex((o) => o.id === value);
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={s.choices} data-count={options.length}>
      {options.map((o, i) => {
        const selected = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={i === (selectedIndex >= 0 ? selectedIndex : 0) ? 0 : -1}
            className={s.choice}
            data-selected={selected || undefined}
            disabled={disabled}
            onClick={() => onPick(o.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {icons?.[o.id] && (
              <span className={s.choiceIcon}>
                <Icon name={icons[o.id]!} />
              </span>
            )}
            <span className={s.choiceLabel}>{labels[o.id]}</span>
            <span className={s.choiceMark} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------- courtesy scale */

export function CourtesyScale({ value, onPick, disabled, t, labelledBy }: PickProps<string>) {
  const options = OPTIONS.courtesy;
  const { refs, onKeyDown } = useRoving(options.length);
  const selectedIndex = options.findIndex((o) => o.id === value);
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={s.courtesy}>
      {options.map((o, i) => {
        const selected = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={i === (selectedIndex >= 0 ? selectedIndex : 0) ? 0 : -1}
            className={s.courtesyCell}
            data-selected={selected || undefined}
            disabled={disabled}
            onClick={() => onPick(o.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className={s.courtesyPips} aria-hidden="true">
              {options.map((_, k) => (
                <i key={k} data-on={k <= i || undefined} />
              ))}
            </span>
            <span className={s.courtesyLabel}>{(t.options.courtesy as Record<string, string>)[o.id]}</span>
          </button>
        );
      })}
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
  const hintId = useId();
  const consentId = useId();
  const hasText = value.trim().length > 0;
  return (
    <div className={s.remarks}>
      <p className={s.hint} id={hintId}>
        {t.questions.noteHint}
      </p>
      <textarea
        className={s.textarea}
        aria-labelledby={labelledBy}
        aria-describedby={hintId}
        placeholder={t.questions.notePlaceholder}
        value={value}
        maxLength={NOTE_MAX_LENGTH}
        rows={4}
        onChange={(e) => onChange(e.target.value)}
        disabled={busy}
      />
      {showConsent && (
        <label className={s.consent} htmlFor={consentId} data-disabled={!hasText || undefined}>
          <input
            id={consentId}
            type="checkbox"
            className={s.consentBox}
            checked={consent && hasText}
            disabled={!hasText || busy}
            onChange={(e) => onConsent(e.target.checked)}
          />
          <span>
            <span className={s.consentLabel}>{t.consent.label}</span>
            <span className={s.consentDetail}>{t.consent.detail}</span>
          </span>
        </label>
      )}
      <div className={s.actions}>
        <button type="button" className={s.primary} onClick={onSubmit} disabled={busy}>
          {t.actions.submit}
        </button>
        {hasText && (
          <button type="button" className={s.quiet} onClick={onSkip} disabled={busy}>
            {t.actions.skipSubmit}
          </button>
        )}
      </div>
    </div>
  );
}
