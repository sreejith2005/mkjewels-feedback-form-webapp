/**
 * CSV export with spreadsheet formula-injection protection (OWASP): any cell
 * starting with = + - @ TAB or CR is prefixed with an apostrophe so Excel /
 * Sheets treat it as text. Every field is quoted.
 */
export function safeCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  // BOM so Excel opens UTF-8 (Hindi / Gujarati / Marathi remarks) correctly
  return "﻿" + [header, ...rows].map((r) => r.map(safeCell).join(",")).join("\r\n") + "\r\n";
}
