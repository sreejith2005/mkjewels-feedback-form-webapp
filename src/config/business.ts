import "server-only";

/**
 * Business configuration. Defaults reproduce the original page (gift, referral
 * offer, 24-hour callback message); each can be switched off with an environment variable.
 * Copy for each item lives in the translation dictionaries (src/lib/i18n).
 */

export const OFFICIAL_SITE_URL = "https://www.mkjewels.in";

/** Branches named in the original page footer. Used only to match the sheet's "Store" values to review links. */
export const BRANCHES = ["Bandra", "Lokhandwala", "Zaveri Bazaar", "Ahmedabad"] as const;

const bool = (v: string | undefined, dflt: boolean) => (v === undefined || v.trim() === "" ? dflt : /^(1|true|yes|on)$/i.test(v.trim()));

/** Configuration the customer page may see. Contains no secrets and no personal data. */
export interface PublicConfig {
  siteUrl: string;
  /** null hides the founder line. */
  founderName: string | null;
  offerEnabled: boolean;
  referralEnabled: boolean;
  referralOfferEnabled: boolean;
  /** Callback commitment in hours shown to customers who ask for a call (original: 24). null = no timeframe. */
  callbackHours: number | null;
}

export function publicConfig(): PublicConfig {
  const e = process.env;
  const raw = e.CALLBACK_COMMITMENT_HOURS?.trim();
  const hours = raw === undefined || raw === "" ? 24 : Number(raw);
  return {
    siteUrl: OFFICIAL_SITE_URL,
    founderName: bool(e.FOUNDER_LINE_ENABLED, true) ? (e.FOUNDER_NAME?.trim() || "Ram Raimalani") : null,
    offerEnabled: bool(e.THANKYOU_OFFER_ENABLED, true),
    referralEnabled: bool(e.REFERRAL_ENABLED, true),
    referralOfferEnabled: bool(e.REFERRAL_OFFER_ENABLED, true),
    callbackHours: Number.isFinite(hours) && hours > 0 ? hours : null,
  };
}

/**
 * Google review link for a branch. GOOGLE_REVIEW_URLS is JSON {"Bandra":"https://g.page/r/..."}.
 * Falls back to GOOGLE_REVIEW_URL. Only https Google links are accepted.
 */
export function reviewUrlFor(store: string | undefined | null): string | null {
  const e = process.env;
  const ok = (u: unknown): u is string =>
    typeof u === "string" && /^https:\/\/(g\.page|maps\.app\.goo\.gl|search\.google\.com|www\.google\.com|g\.co|goo\.gl)\//.test(u);
  if (store && e.GOOGLE_REVIEW_URLS) {
    try {
      const map = JSON.parse(e.GOOGLE_REVIEW_URLS) as Record<string, string>;
      const key = Object.keys(map).find((k) => k.trim().toLowerCase() === store.trim().toLowerCase());
      if (key && ok(map[key])) return map[key];
    } catch {
      /* malformed JSON → fall back */
    }
  }
  return ok(e.GOOGLE_REVIEW_URL) ? e.GOOGLE_REVIEW_URL : null;
}
