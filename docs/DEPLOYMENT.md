# Deployment guide

> **Nothing in this guide has been carried out against live systems.** No deployment, repository publication, spreadsheet change or customer message has been made. Each step that touches a live system is marked ⚠ and needs MK Jewels' approval first.

Contents: 1 Local installation · 2 Environment variables · 3 Google Sheets preparation · 4 Apps Script deployment · 5 Required permissions · 6 Migrating the existing automation · 7 Management authentication · 8 GitHub repository · 9 Vercel project · 10 Production environment variables · 11 Custom domain (optional) · 12 Production verification · 13 Rollback

---

## 1. Local installation

Requirements: Node.js ≥ 20.9 (developed on 24), npm, and Google Chrome (only for `npm run screenshots`).

```bash
npm install
cp .env.example .env.local        # then edit — see §2
npm run dev                       # http://localhost:3000
```

With `DATA_SOURCE=mock`, the app runs entirely on **synthetic demo data**, with a banner saying so on every dashboard page. Demo links:

| URL | Shows |
|---|---|
| `/?t=demo-welcome` | Personalised link, fresh visit |
| `/?t=demo-partial` | Visit already rated 6, questionnaire unfinished |
| `/?t=demo-complete` | Already submitted |
| `/?t=demo-expired` | Expired link |
| `/?t=unknown123` | Invalid link |
| `/` | Walk-in (no link) |
| `/manage` | Dashboard. Set `DEV_AUTH_EMAIL` to get a "Development sign-in" button |

The mock keeps its data in memory; restart the dev server to reset it.

Quality gates:

```bash
npm run check          # typecheck + lint + tests
npm run build          # production build
npm run screenshots    # needs a running server: BASE_URL=http://localhost:3000 npm run screenshots [scenario]
```

## 2. Environment variables

Every variable is documented in `.env.example`. The server validates them on first use (`src/lib/server/env.ts`). A bad configuration returns "temporarily unavailable" to customers and a configuration notice on the dashboard. **It never pretends a write succeeded.**

| Variable | Required in production | Notes |
|---|---|---|
| `APPS_SCRIPT_URL` | yes | `https://script.google.com/macros/s/…/exec` |
| `APPS_SCRIPT_SHARED_SECRET` | yes | ≥ 32 chars; identical to Script Property `API_SHARED_SECRET` |
| `APP_BASE_URL` | yes | e.g. `https://feedback.mkjewels.in` (no trailing slash) |
| `SESSION_SECRET` | yes | ≥ 32 random chars |
| `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET` | yes | §7 |
| `MANAGEMENT_ALLOWLIST` | yes | `a@x.com,b@x.com:viewer` |
| `GOOGLE_REVIEW_URL` / `GOOGLE_REVIEW_URLS` | recommended | Without them, the review link is hidden |
| `DATA_SOURCE` | no | defaults to `apps-script` in production; `mock` is refused there |
| `DEV_AUTH_EMAIL` | **must be unset** | the app refuses to run if it is set in production |
| feature flags | no | `FOUNDER_LINE_ENABLED`, `THANKYOU_OFFER_ENABLED`, `REFERRAL_ENABLED`, `REFERRAL_OFFER_ENABLED`, `CALLBACK_COMMITMENT_HOURS`, `WALKIN_ENABLED`, `GOOGLE_FORM_MIRROR` (see DECISIONS.md) |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

## 3. Google Sheets preparation

⚠ **Rehearse on a copy first.** File ▸ Make a copy of the live spreadsheet. The copy also copies its bound Apps Script, so it can be a complete staging environment. Do §3–§6 on the copy, run §12 against it, and only then repeat on the live sheet.

1. The visit tab must be named `Visits` (or change `CONFIG.SHEET_NAME`) with headers `Customer Name`, `Phone`, `Sales Executive`.
2. **Recommended:** add a `Store` column (exact text, e.g. `Bandra`). Without it, branch analytics and per-branch review links are unavailable; the dashboard says so instead of guessing.
3. Do not rename or reorder the existing automation columns. `setup()` only **appends** new columns at the right and creates two tabs: `Walk-in Responses` and `Callback Log`.
4. Existing rows remain valid. Older responses are read from the original "Customer Remarks" summary and flagged "pre-upgrade" in the dashboard.

## 4. Apps Script deployment

1. In the spreadsheet: Extensions ▸ Apps Script. Keep a copy of the current code (File ▸ Make a copy of the project, or paste it into a file). This is your rollback (§13).
2. Replace `Code.gs` with `apps-script/Code.gs` from this repository. Fill in `CONFIG` (`WHATSAPP_FROM`, `MANAGER_WHATSAPP`, `OWNER_EMAIL`, `SALES_EMAIL`, `FEEDBACK_PAGE_URL` = the new app's URL with a trailing `/`). These values are not secrets.
3. Project Settings ▸ Script properties:

   | Property | Value |
   |---|---|
   | `API_SHARED_SECRET` | same as Vercel `APPS_SCRIPT_SHARED_SECRET` |
   | `DOUBLETICK_API_KEY` | DoubleTick key (moved out of the code) |
   | `LINK_FORMAT` | `opaque` (default). Use `legacy` only to keep sending old-style links temporarily |
   | `ACCEPT_LEGACY_IDS` | `true` while links already sent (old `?t=MK…`) are still in customers' hands |
   | `LEGACY_ENDPOINT_ENABLED` | `true` during migration (old cached page), then `false` |
   | `LINK_EXPIRY_DAYS` | optional, e.g. `30`; `0` = never |
   | `CALLBACK_SHEET_TEXT` | optional; default `YES – call within 24h` |

4. Run `setup()` once from the editor and approve the permissions (§5). Re-running it is safe.
5. Deploy ▸ **Manage deployments** ▸ edit the existing web-app deployment ▸ Version: *New version*. Keep **Execute as: Me** and **Who has access: Anyone**. Editing the existing deployment keeps the same `/exec` URL.
6. Copy the `/exec` URL into Vercel's `APPS_SCRIPT_URL`.

## 5. Required permissions

| Who | Permission | Why |
|---|---|---|
| Apps Script (runs as the owner) | Spreadsheets, `UrlFetchApp` (external requests), `MailApp` (send e-mail), triggers, Script Properties, Cache | Same as the original, plus Cache for nonce replay protection |
| Web-app access | "Anyone" | Vercel calls it without a Google login. Requests without a valid signature are rejected |
| Google Cloud OAuth client | `openid email profile` | Dashboard sign-in only. The app never reads Drive, Sheets or Gmail through OAuth |
| Vercel | Environment variables only | No Google service-account keys are needed |
| Dashboard users | Listed in `MANAGEMENT_ALLOWLIST`; `:viewer` = read-only (no callback updates, no CSV export) | Least privilege |

## 6. Migrating the existing automation

Order matters. Each step is reversible.

1. Deploy the app (§9) **with the staging sheet's** `/exec` URL and verify it (§12).
2. On the live sheet: deploy the new Apps Script (§4) with `LINK_FORMAT=legacy`, `ACCEPT_LEGACY_IDS=true` and `LEGACY_ENDPOINT_ENABLED=true`. Behaviour for customers is unchanged; the API is ready.
3. Point Vercel at the live `/exec` URL. Set `CONFIG.FEEDBACK_PAGE_URL` to the Vercel URL and switch `LINK_FORMAT` to `opaque`. New WhatsApp links now carry only a token.
4. Links already sent (`?t=MK…&name=…`) keep working. The app ignores the PII parameters, strips them from the address bar, and looks the visit up by ID.
5. If the old HTML page stays hosted, its form-encoded posts keep landing in the sheet while `LEGACY_ENDPOINT_ENABLED=true`. Take the old page down (or redirect it to the new app) once traffic stops.
6. After the longest reminder window (96 h) **plus** any `LINK_EXPIRY_DAYS`, set `ACCEPT_LEGACY_IDS=false` and `LEGACY_ENDPOINT_ENABLED=false`.
7. **Google Form mirror.** The Form's response sheet keeps receiving every completed response. Reconcile with the dashboard's "could not be copied" notice: rows whose `Form Mirror` starts with `FAILED`. Turn the mirror off (`GOOGLE_FORM_MIRROR=false`) only when nothing depends on that sheet.
8. DoubleTick templates are unchanged. `{{2}}` still receives the link, which is now just shorter.

## 7. Management authentication

1. Google Cloud Console ▸ create a project (or use an existing one) ▸ OAuth consent screen: *Internal* if MK Jewels uses Google Workspace, otherwise *External* in production mode with only `openid email profile`.
2. Credentials ▸ Create OAuth client ID ▸ *Web application*.
   * Authorised JavaScript origins: `https://<your-domain>`
   * Authorised redirect URIs: `https://<your-domain>/api/auth/callback`. Add one per domain (Vercel URL and custom domain); `APP_BASE_URL` decides which one is used.
3. Put the client ID and secret into Vercel. Optionally set `GOOGLE_WORKSPACE_DOMAIN` to restrict the account picker.
4. Set `MANAGEMENT_ALLOWLIST`. Only verified Google e-mails on the list can sign in. Removing an address revokes access at the user's next request.

## 8. GitHub repository

⚠ Create the repository as **private**. Do not make it public without review.

```bash
git init && git add . && git commit -m "MK Jewels customer experience platform"
git remote add origin git@github.com:<org>/<repo>.git && git push -u origin main
```

* `.gitignore` excludes `.env*` (except `.env.example`), `.next/`, `node_modules/` and `screenshots/`.
* `reference/` (the original HTML and Apps Script, including the staff names list) is listed in `.gitignore` and is **not** in the repository. It stays on the original machine only. Keep a private backup of it.
* Before every push, check `git status` for anything private.
* `AGENTS.md` is generated by Next.js dev tooling (agent guidance only). It is harmless to commit.
* Suggested CI: `npm ci && npm run check && npm run build`.

## 9. Vercel project

1. Vercel ▸ Add New ▸ Project ▸ import the GitHub repository. Framework preset: **Next.js**. Build command `next build` (default), output default, Node 20+.
2. Add the environment variables (§10) for **Production**. For **Preview** deployments, use the staging sheet's URL and secret, never the live one.
3. Deploy. Customer URL: `https://<project>.vercel.app/?t=…`. Dashboard: `/manage`.
4. Optional hardening: Vercel Firewall rate-limit rules on `/api/feedback/*` (the built-in limiter is per instance).

## 10. Production environment variables

Minimum production set:

```
APPS_SCRIPT_URL=https://script.google.com/macros/s/<id>/exec
APPS_SCRIPT_SHARED_SECRET=<≥32 random chars>
APP_BASE_URL=https://feedback.mkjewels.in
SESSION_SECRET=<≥32 random chars>
GOOGLE_OAUTH_CLIENT_ID=…
GOOGLE_OAUTH_CLIENT_SECRET=…
MANAGEMENT_ALLOWLIST=owner@…,manager@…
GOOGLE_REVIEW_URL=https://g.page/r/…/review
```

Leave `DATA_SOURCE`, `DEV_AUTH_EMAIL` and `ALLOW_MOCK_DATA` **unset**. Decide the customer-facing promises before go-live (DECISIONS.md): `CALLBACK_COMMITMENT_HOURS`, `THANKYOU_OFFER_ENABLED`, `REFERRAL_OFFER_ENABLED`, `FOUNDER_LINE_ENABLED`.

Rotating `APPS_SCRIPT_SHARED_SECRET`: set the new value in Script Properties and Vercel together. Requests fail as "unavailable" during the gap; customers can retry and their draft is kept.

## 11. Custom domain (optional)

Proposed: `feedback.mkjewels.in`. ⚠ This needs access to the mkjewels.in DNS; it is not assumed to exist.

1. Vercel ▸ Project ▸ Settings ▸ Domains ▸ add `feedback.mkjewels.in`.
2. At the DNS provider: `CNAME feedback → cname.vercel-dns.com` (use the value Vercel shows).
3. After the certificate is issued: update `APP_BASE_URL`, add the OAuth origin and redirect URI (§7), and set `CONFIG.FEEDBACK_PAGE_URL` in Apps Script.
4. The `*.vercel.app` URL keeps working.

## 12. Production verification

Run on staging first, then on production with a **staff test row** (staff member's own phone, name "TEST – …"). Never use a real customer.

| # | Check | Expected |
|---|---|---|
| 1 | `GET /` and `/manage/login` | 200, security headers present, `X-Robots-Tag: noindex` |
| 2 | Add a test row in `Visits` | Within 10 min (in sending hours): Feedback ID + token, WhatsApp received, link contains only `?t=` |
| 3 | Open the link, tap 3 | Row: Score 3, Result Negative, red row, **one** negative alert (WhatsApp + e-mail) |
| 4 | Go back, change to 9 | Row updates to 9/Positive; "System Note" records the change; no second alert |
| 5 | Finish the promoter path with a note and consent | Completed At set; structured columns filled; "Customer Remarks" in the original format with `[OK to share]`; Testimonial Consent YES |
| 6 | Reopen the link | "Already submitted" |
| 7 | Form response sheet | A new response; `Form Mirror` = `OK · …` |
| 8 | Walk-in at `/` | A row in "Walk-in Responses" |
| 9 | Detractor + callback test | Callback text + "Callback Status: Pending"; details e-mail; appears in `/manage/callbacks`; status change logged in "Callback Log" with your e-mail |
| 10 | Old-style link `?t=MK…&name=…` | Works; the address bar no longer shows the name or phone |
| 11 | `/manage` as an e-mail **not** on the allowlist | "not authorised" |
| 12 | CSV export, open in Excel/Sheets | No formulas evaluated; Indic text intact |
| 13 | Lighthouse (mobile) on `/?t=<test>` | Record the scores; targets in the README |

Delete the test rows afterwards, or mark them "TEST" so analytics can exclude them.

## 13. Rollback

| Situation | Action | Data impact |
|---|---|---|
| App problem after a Vercel deploy | Vercel ▸ Deployments ▸ previous ▸ *Promote to Production* (instant) | None |
| New Apps Script misbehaving | Apps Script ▸ Manage deployments ▸ edit ▸ select the previous **version** (same URL) | New columns stay; the old script ignores them |
| Need the old customer page back | Set `LINK_FORMAT=legacy` (or restore the old script), point `CONFIG.FEEDBACK_PAGE_URL` at the old page, keep `LEGACY_ENDPOINT_ENABLED=true` | The old page writes the original columns as before |
| Leaked shared secret | Rotate it (§10). Old signatures stop working immediately | — |
| Bad dashboard access | Remove the e-mail from `MANAGEMENT_ALLOWLIST` and redeploy env (effective on the next request); rotate `SESSION_SECRET` to end every session | — |

The original files are preserved locally in `reference/` (not in git) for a full revert.
