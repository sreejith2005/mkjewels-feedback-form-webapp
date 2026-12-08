# Architecture

## Decision summary

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TypeScript (strict)** | One deployable unit for the customer page, the dashboard and a server-side API layer; first-class on Vercel; server components keep secrets and PII on the server |
| System of record | **Google Sheets via a small Apps Script web app** (`apps-script/Code.gs`) | The brief: Sheets/Apps Script, no new database. The script creates its own tabs and only stores data |
| Server ↔ Apps Script | Signed JSON envelope (HMAC-SHA256, timestamp, nonce) over HTTPS | The Apps Script URL is public by nature; the signature makes it reject anything not from this server |
| Browser ↔ server | Same-origin JSON routes (`/api/feedback/*`, `/api/manage/*`), zod-validated, rate-limited | Real acknowledgements, unlike the original `no-cors` posts |
| Styling | Hand-written CSS (design tokens + CSS Modules), no UI kit, no animation library | Total control of the luxury look; small bundle; no generic component-library look |
| Auth (dashboard) | Google OIDC (PKCE, state, nonce) → allowlist → signed HttpOnly session cookie (8 h) | No password storage; the allowlist lives in env and is re-checked on every request |
| i18n | Typed dictionaries (`src/lib/i18n/*.ts`), language in a cookie, client-side switching without losing state | Four short dictionaries need no framework; type-checked completeness |
| Tests | Vitest (unit/service), Playwright-core screenshot/overflow script | Fast; works with the locally installed Chrome |

Rejected: a separate SPA and API (two deployments for no gain); Supabase/Firebase/Postgres (forbidden without authorisation and unnecessary at this volume); calling Apps Script from the browser (exposes the endpoint and makes signing impossible).

## Request flows

```
Customer phone                       Vercel (Next.js)                          Google Sheet (Apps Script)
──────────────                       ────────────────                          ──────────────────────────
GET /?name&phone&exec&t ────────▶  page.tsx (server): clean the link details (cleanCustomer)
◀── HTML ("Hello <first name>")

tap score  ── POST /api/feedback/score {submissionId, ref?, customer, score, seq, lang}
                                     zod → service → signed `score` ───────────────▶ create/update row: Score, Result, colour
           ◀── {status: saved|stale|already_submitted}

submit     ── POST /api/feedback/submit {submissionId, ref?, customer, seq, lang, answers}
                                     prune + completeness check → signed `submit` ──▶ answers, Remarks, Lead, Completed At
           ◀── {status: completed|already_submitted}

Manager browser
GET /manage/*  → proxy.ts (cookie gate, CSP nonce) → requireUser() (allowlist) → loadRecords() (60 s cache)
                                     → `dashboard` ─────────────────────────────────▶ all rows
POST /api/manage/callback → manager role → `callback` ─────────────────────────────▶ Callback Status + Callback Log
GET  /api/manage/export   → manager role → CSV (formula-safe)
```

## Consistency rules

* **Versioned score writes.** Each score or submit carries `seq` (a monotonic client timestamp). Apps Script stores "Response Version" and ignores `seq ≤ version`, so a slow, older request can never overwrite a newer answer.
* **One row per link.** Rows are keyed by the link reference (`?t=`) or, without one, by a browser-generated UUID, so retries update the same row.
* **One completion per row.** "Completed At" locks the row; later submits return `already_submitted`.
* **Server re-derives the questionnaire branch** (`pruneAnswers`, `checkComplete`) before writing, so answers from an abandoned branch never reach the sheet.
* **Never claim success that did not happen.** Only a parsed `{ok:true}` from Apps Script counts; anything else is `unavailable` (503) and the customer sees a retry, with their draft kept locally.

## Code map

```
src/
  app/
    page.tsx                    customer entry (server): reads and cleans the link details
    api/feedback/{score,submit} customer write API
    api/auth/{google,callback,logout,dev}   dashboard sign-in
    api/manage/{callback,export}            dashboard actions
    manage/…                    dashboard pages (overview, callbacks, occasions, testimonials, explorer, login)
  proxy.ts                      auth gate + nonce CSP (Next 16 "proxy", formerly middleware)
  components/customer/          FeedbackApp (state machine), controls, chrome, outcomes, icons
  components/manage/            Shell, filters, charts (SVG, no library), CallbackControl
  config/business.ts            branches, public feature flags, review-link resolution
  lib/questionnaire/            definition (canonical IDs ↔ legacy labels) + engine (path, prune, progress, legacy formats)
  lib/i18n/                     en, hi, gu, mr
  lib/feedback/                 shared types, zod schemas, link-detail cleaning
  lib/server/                   env validation, Apps Script client, mock repo, service, form mirror, rate limit, log redaction
  lib/analytics/                normalise rows (incl. legacy summary parsing), IST dates, metrics, CSV
  lib/auth/                     session (jose HS256), Google OIDC
apps-script/Code.gs             sheet receiver; creates its own tabs (deploy manually — DEPLOYMENT.md)
reference/                      untouched originals (never served)
scripts/                        logo builder (build_logo_assets.py), screenshot/overflow checker
tests/                          vitest suites
```

## Security model

| Threat | Control |
|---|---|
| Reading data through links | Links only carry the customer's own details; the page never reads anything back from the sheet |
| Forged writes to Apps Script | HMAC signature, ±5 min window, one-time nonce (CacheService); secret only in Vercel env + Script Properties |
| Tampered request fields | strict zod schemas (unknown keys rejected), option IDs whitelisted, server-side pruning, link details cleaned and length-limited, optional `EXECUTIVES` list |
| CSRF on JSON routes | same-origin check (`Origin`/`Sec-Fetch-Site`) + JSON content type + SameSite=Lax cookies; logout is POST + same-origin |
| XSS | React escaping, no `dangerouslySetInnerHTML`, nonce-based CSP with `strict-dynamic`, `object-src 'none'`, `frame-ancestors 'none'` |
| Formula injection | `safe_()` in Apps Script; `safeCell()` in CSV |
| Session theft | HttpOnly, Secure (prod), SameSite=Lax, 8 h expiry, allowlist re-checked on every request (removing an e-mail revokes access immediately) |
| Data leakage | `Referrer-Policy: same-origin`, `noindex` everywhere + robots.txt, logs redact phones/e-mails |
| Mock data in production | `getEnv()` refuses `DATA_SOURCE=mock` and `DEV_AUTH_EMAIL` in production |

Known limits: the rate limiter is per serverless instance (best effort; add Vercel Firewall rules for stronger limits); CSP keeps `style-src 'unsafe-inline'` (required for React inline style attributes; no inline scripts are allowed).

## Performance

Server-rendered first paint. The customer bundle has no chart, date or i18n libraries. Fonts come from `next/font` with Indic fonts loaded only for their `unicode-range`. The logo is a pre-sized PNG. Dashboard reads are cached for 60 s per instance with a single in-flight request.
