# Deployment guide

Three pieces: a **Google Sheet** that stores the responses, the **Apps Script** inside it that receives them, and the **web app on Vercel**. The script sends nothing to anyone: once a response is in the sheet, the job is done.

## 1. Make a shared secret

The web app and the script prove who they are with the same random secret. Generate one (at least 32 characters) and keep it for steps 2 and 4:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## 2. Google Sheet + Apps Script (5 minutes, nothing to build by hand)

1. Create a **new, empty Google Sheet** (for example "MK Jewels – Feedback"), signed in with the Google account that should own the data.
2. **Extensions ▸ Apps Script.** Delete the sample code and paste the whole of `apps-script/Code.gs`.
3. On the line `const SHARED_SECRET = 'PASTE_THE_SAME_SECRET_AS_IN_VERCEL';` put your secret between the quotes. Save (Ctrl+S).
   *(Alternative that keeps the secret out of the code: ⚙ Project Settings ▸ Script Properties ▸ add `API_SHARED_SECRET` = your secret. The property wins over the line in the code.)*
4. **Deploy ▸ New deployment ▸** ⚙ **Web app**
   * Execute as: **Me**
   * Who has access: **Anyone** (the script still rejects every request that is not signed with your secret)
   * **Deploy**, then **Authorize access** and allow it (choose your account ▸ Advanced ▸ Go to project ▸ Allow). It only asks for access to this spreadsheet.
5. Copy the **Web app URL** (ends in `/exec`).

You do **not** create tabs or headers. On the first response the script creates the **Responses** tab with all its headers (and removes the empty "Sheet1"). The **Callback Log** tab is created the first time a manager updates a callback in the dashboard.

> Changing the code later: **Deploy ▸ Manage deployments ▸ ✏ Edit ▸ Version: New version ▸ Deploy**. This keeps the same URL. ("New deployment" would give a new URL.)

## 3. Dashboard sign-in (Google)

1. Google Cloud Console ▸ create a project ▸ **OAuth consent screen**: *Internal* if MK Jewels uses Google Workspace, otherwise *External* (publish it; scopes `openid email profile` only).
2. **Credentials ▸ Create credentials ▸ OAuth client ID ▸ Web application.**
   * Authorised JavaScript origins: `https://<your-vercel-domain>`
   * Authorised redirect URIs: `https://<your-vercel-domain>/api/auth/callback`
3. Keep the Client ID and Client secret for step 4.

## 4. Vercel

Project ▸ Settings ▸ Environment Variables (Production):

| Variable | Value |
|---|---|
| `DATA_SOURCE` | `apps-script` |
| `APPS_SCRIPT_URL` | the `/exec` URL from step 2 |
| `APPS_SCRIPT_SHARED_SECRET` | the secret from step 1 (exactly the same) |
| `APP_BASE_URL` | `https://<your-vercel-domain>` (no trailing slash) |
| `SESSION_SECRET` | another random string, 32+ characters |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | from step 3 |
| `MANAGEMENT_ALLOWLIST` | e-mails allowed into `/manage`, comma-separated; add `:viewer` for read-only |
| `GOOGLE_REVIEW_URL` | *(optional)* your Google review link, shown to scores 9–10 |
| `EXECUTIVES` | *(optional)* staff names, comma-separated; other `exec` names in links are dropped |

Everything else has defaults that match the original page (gift for 7+, referral with welcome gift for 9–10, "manager will call you within 24 hours"); see `.env.example` to change them.

Then **Deployments ▸ ⋯ ▸ Redeploy** so the variables take effect.

## 5. Links for customers

Same format as the original page. Every part is optional:

```
https://<your-domain>/?name=Priya%20Shah&phone=9876543210&exec=Asha&t=BILL1234
```

* `name` – greeting ("Hello Priya") and the Customer Name column
* `phone` – stored in the Phone column (10-digit mobile; +91 / 0 prefixes are removed)
* `exec` – Sales Executive column
* `t` – your own reference (bill or visit number: letters, digits, `-`, `_`). With it, one link = one row, and the customer cannot submit twice; reopening shows the thank-you screen
* `store` – *(optional)* branch, used for per-branch review links and the dashboard's branch table

## 6. Check it works (before sending links)

1. Open your Vercel URL with a test link such as `/?name=Test&phone=9999999999&exec=Test&t=TEST001`.
2. Tap a score. Within a few seconds the sheet should have a **Responses** tab with one row (score, name, phone, Partial).
3. Finish the questions. The row becomes **Completed** with the answers filled in.
4. Open the link again: it shows the thank-you screen. Visit `/?t=TEST001&reset=1` to clear that on your phone.
5. Sign in at `/manage` with an allow-listed e-mail; the test response is listed. Delete the test row from the sheet afterwards.

If the score does not arrive, see **Troubleshooting** below.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Customer sees "We couldn't save that just now" | Vercel cannot reach the script: check `APPS_SCRIPT_URL` ends in `/exec`, the deployment is "Anyone", and you redeployed Vercel after setting variables |
| Vercel logs say "rejected the signature" | The two secrets differ, or the secret in the script is still `PASTE_…`. They must be identical and 32+ characters |
| Vercel logs say "non-JSON" | The web app is not deployed for "Anyone", or authorisation was not completed (step 2.4) |
| A code change in the script has no effect | Publish a **new version** of the existing deployment (see the note in step 2) |
| Dashboard sign-in fails with `redirect_uri_mismatch` | The redirect URI in Google Cloud must be exactly `<APP_BASE_URL>/api/auth/callback` |

## Local development

```bash
npm install
cp .env.example .env.local     # DATA_SOURCE=mock uses synthetic demo data
npm run dev                    # http://localhost:3000/?name=Test&t=DEMO1
npm run check                  # typecheck + lint + tests
```

`DATA_SOURCE=mock` and `DEV_AUTH_EMAIL` are refused in production.

## Rollback

Vercel ▸ Deployments ▸ pick the previous deployment ▸ **Promote to Production**. Responses already in the sheet are not affected.
