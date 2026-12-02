/**
 * Minimal structured logger that redacts personal data before anything reaches
 * Vercel logs: phone numbers, e-mail addresses and feedback tokens.
 */
const PHONE = /(?<!\d)(?:\+?91[-\s]?)?[6-9]\d{4}[-\s]?\d{5}(?!\d)/g;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TOKEN = /\b(t=|token[":=\s]+)([\w-]{6,})/gi;

export function redact(input: unknown): string {
  const s = typeof input === "string" ? input : (() => { try { return JSON.stringify(input); } catch { return String(input); } })();
  return s.replace(PHONE, "[phone]").replace(EMAIL, "[email]").replace(TOKEN, (_m, p: string) => p + "[token]");
}

type Level = "info" | "warn" | "error";
function write(level: Level, event: string, detail?: unknown) {
  const line = `[mk] ${event}` + (detail === undefined ? "" : " " + redact(detail));
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, detail?: unknown) => write("info", event, detail),
  warn: (event: string, detail?: unknown) => write("warn", event, detail),
  error: (event: string, detail?: unknown) => write("error", event, detail),
};
