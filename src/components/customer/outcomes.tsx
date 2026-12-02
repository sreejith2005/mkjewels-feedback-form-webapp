"use client";

import { useEffect, useRef } from "react";
import { format, type Dictionary } from "@/lib/i18n";
import type { Segment } from "@/lib/questionnaire/definition";
import type { PublicConfig } from "@/config/business";
import { DiamondMark } from "./chrome";
import { ExternalArrow } from "./icons";
import s from "./app.module.css";
import q from "./question.module.css";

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
    <section className={s.outcome} data-segment={segment} aria-labelledby="outcome-title">
      <DiamondMark calm={segment === "detractor"} />
      <h1 id="outcome-title" className={s.outcomeTitle} tabIndex={-1} ref={heading}>
        <span>{t.thanks.titleA}</span> <em>{t.thanks.titleB}</em>
      </h1>
      <p className={s.outcomeText}>{message}</p>
      <p className={s.rating}>{format(t.thanks.rating, { score })}</p>

      {(config.offerEnabled || referral || config.reviewUrl) && (
        <div className={s.extras}>
          {config.offerEnabled && (
            <div className={s.offer}>
              <p className={s.offerTitle}>{t.thanks.offerTitle}</p>
              <p>{t.thanks.offer}</p>
            </div>
          )}
          {referral && (
            <div className={s.extraBlock}>
              <a className={q.primary} href={referral} target="_blank" rel="noopener noreferrer">
                {t.thanks.referralCta}
                <span className="visually-hidden"> {t.a11y.externalLink}</span>
              </a>
              {config.referralOfferEnabled && <p className={s.small}>{format(t.thanks.referralOfferNote, { offer: t.thanks.referralOffer })}</p>}
            </div>
          )}
          {config.reviewUrl && (
            <div className={s.extraBlock}>
              <a className={s.textLink} href={config.reviewUrl} target="_blank" rel="noopener noreferrer">
                {t.thanks.reviewCta} <ExternalArrow />
                <span className="visually-hidden"> {t.a11y.externalLink}</span>
              </a>
              <p className={s.small}>{t.thanks.reviewNote}</p>
            </div>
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
    <section className={s.status} data-tone={tone} aria-labelledby="status-title" role={tone === "error" ? "alert" : undefined}>
      <span className={s.statusRule} aria-hidden="true" />
      <h1 id="status-title" className={s.statusTitle} tabIndex={-1} ref={heading}>
        {title}
      </h1>
      <p className={s.statusBody}>{body}</p>
      {(action || siteLink) && (
        <div className={q.actions}>
          {action && (
            <button type="button" className={q.primary} onClick={action.onClick} disabled={action.busy}>
              {action.label}
            </button>
          )}
          {siteLink && (
            <a className={s.textLink} href={siteLink} rel="noopener noreferrer">
              {t.thanks.visitSite}
            </a>
          )}
        </div>
      )}
    </section>
  );
}

export function Submitting({ t }: { t: Dictionary }) {
  return (
    <div className={s.submitting} role="status" aria-live="polite">
      <span className={s.loaderLine} aria-hidden="true" />
      <p>{t.status.submitting}</p>
    </div>
  );
}
