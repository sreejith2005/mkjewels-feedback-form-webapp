import "server-only";

/**
 * Business configuration. The page makes no offers, gifts or time-bound promises.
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
  referralEnabled: boolean;
}

export function publicConfig(): PublicConfig {
  const e = process.env;
  return {
    siteUrl: OFFICIAL_SITE_URL,
    founderName: bool(e.FOUNDER_LINE_ENABLED, true) ? (e.FOUNDER_NAME?.trim() || "Ram Raimalani") : null,
    referralEnabled: bool(e.REFERRAL_ENABLED, true),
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
