import en, { type Dictionary } from "./en";
import hi from "./hi";
import gu from "./gu";
import mr from "./mr";

export type { Dictionary };
export const LANGS = ["en", "hi", "gu", "mr"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "en";
/** Non-personal preference cookie so the server renders the chosen language first time. */
export const LANG_COOKIE = "mk_lang";

export const DICTIONARIES: Record<Lang, Dictionary> = { en, hi, gu, mr };

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

export function dict(lang: Lang): Dictionary {
  return DICTIONARIES[lang] ?? en;
}

/** Replaces {name} placeholders. Values are inserted as plain text (React escapes on render). */
export function format(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
