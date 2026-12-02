"use client";

import { useEffect, useRef } from "react";
import { format, type Dictionary } from "@/lib/i18n";
import type { Segment } from "@/lib/questionnaire/definition";
import type { PublicConfig } from "@/config/business";
import { THANKS_EMOJI } from "./emoji";
import s from "./classic.module.css";

export type CustomerConfig = PublicConfig & { reviewUrl: string | null };

function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}

/* ------------------------------------------------------------ completion */

export function Completion({
  score,
  segment,
  callback,
  walkIn,
  firstName,
  config,
  t,
}: {
  score: number;
  segment: Segment;
  callback: boolean;
  /** Anonymous walk-in: no phone on record, so a call cannot be promised. */
  walkIn?: boolean;
  firstName: string | null;
  config: CustomerConfig;
  t: Dictionary;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const message =
    segment === "promoter"
      ? t.thanks.promoter
      : segment === "passive"
        ? t.thanks.passive
        : callback && walkIn
          ? t.thanks.detractorCallbackWalkin
          : callback
          ? config.callbackHours
            ? format(t.thanks.detractorCallbackHours, { hours: config.callbackHours })
            : t.thanks.detractorCallback
          : t.thanks.detractor;

  const referral = (() => {
    if (segment !== "promoter" || !config.referralEnabled) return null;
    const text = config.referralOfferEnabled
      ? format(t.thanks.referralMessageOffer, { name: firstName ? ` (${firstName})` : "", offer: t.thanks.referralOffer })
      : format(t.thanks.referralMessage, { site: `: ${config.siteUrl}` });
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  })();

  return (
    <section className={`${s.thanks} ${s.slide}`} data-segment={segment} aria-labelledby="outcome-title">
      <div className={s.big} aria-hidden="true">
        {THANKS_EMOJI[segment]}
      </div>
      <h1 id="outcome-title" className={s.thanksTitle} tabIndex={-1} ref={heading}>
        <span className={s.serif}>{t.thanks.titleA}</span> <span className={s.script}>{t.thanks.titleB}</span>
      </h1>
      <p>{message}</p>
      <span className={s.score}>{format(t.thanks.rating, { score })}</span>

      {(config.offerEnabled || referral || config.reviewUrl) && (
        <div className={s.extras}>
          {config.offerEnabled && (
            <div className={s.gift}>
              <b>🎁 {t.thanks.offerTitle}</b>
              <br />
              {t.thanks.offer}
            </div>
          )}
          {config.reviewUrl && (
            <>
              <a className={s.btn} href={config.reviewUrl} target="_blank" rel="noopener noreferrer">
                ⭐ {t.thanks.reviewCta}
                <span className="visually-hidden"> {t.a11y.externalLink}</span>
              </a>
              <p className={s.smallNote}>{t.thanks.reviewNote}</p>
            </>
          )}
          {referral && (
            <>
              <a className={`${s.btn} ${s.ghost}`} href={referral} target="_blank" rel="noopener noreferrer">
                💬 {t.thanks.referralCta}
                <span className="visually-hidden"> {t.a11y.externalLink}</span>
              </a>
              {config.referralOfferEnabled && <p className={s.smallNote}>{format(t.thanks.referralOfferNote, { offer: t.thanks.referralOffer })}</p>}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/* --------------------------------------------------------- status panels */

export function StatusPanel({
  title,
  body,
  action,
  siteLink,
  t,
  tone = "neutral",
}: {
  title: string;
  body: string;
  action?: { label: string; onClick: () => void; busy?: boolean };
  siteLink?: string;
  t: Dictionary;
  tone?: "neutral" | "error";
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <section className={`${s.status} ${s.slide}`} data-tone={tone} aria-labelledby="status-title" role={tone === "error" ? "alert" : undefined}>
      <h1 id="status-title" tabIndex={-1} ref={heading}>
        {title}
      </h1>
      <p>{body}</p>
      {action && (
        <button type="button" className={s.btn} onClick={action.onClick} disabled={action.busy}>
          {action.label}
        </button>
      )}
      {siteLink && (
        <a className={s.link} href={siteLink} rel="noopener noreferrer">
          {t.thanks.visitSite}
        </a>
      )}
    </section>
  );
}

export function Submitting({ t }: { t: Dictionary }) {
  return (
    <div className={`${s.submitting} ${s.slide}`} role="status" aria-live="polite">
      {t.status.submitting}
    </div>
  );
}
