import type { Customer } from "./types";

/**
 * Cleans the customer details that arrive in the feedback link
 * (?name=&phone=&exec=&store=&t=, the original page's format). Used on the
 * page (for the greeting) and again on the server before anything is written.
 */
const text = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** Last 10 digits of an Indian mobile number (handles +91 / 0 prefixes); "" if not valid. */
export function cleanPhone(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  const last10 = d.slice(-10);
  return last10.length === 10 && /^[6-9]/.test(last10) ? last10 : "";
}

export function cleanCustomer(raw: Partial<Record<keyof Customer, unknown>>, executives: readonly string[] = []): Customer {
  let exec = text(raw.exec, 80);
  // Like the original page: when a staff list is configured, an unknown executive name is dropped.
  if (exec && executives.length) {
    const match = executives.find((e) => e.toLowerCase() === exec.toLowerCase());
    exec = match ?? "";
  }
  return { name: text(raw.name, 80), phone: cleanPhone(raw.phone), exec, store: text(raw.store, 60) };
}

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] || null;
