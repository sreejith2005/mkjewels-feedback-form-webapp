# Feature parity — original → new

Status legend:
- **Tested**: covered by automated tests (`npm test`) and/or exercised in the browser against the mock backend.
- **Untested-live**: implemented, but not yet run against the real Google services (Apps Script, Google OAuth). Nothing in this project has been run against live services. See DEPLOYMENT.md §12 for the staging test plan.

IDs refer to `docs/REFERENCE_AUDIT.md`.

## Customer page

| ID | Original feature | Original implementation | New implementation | Dependencies | Testing status | Change / justification |
|---|---|---|---|---|---|---|
| A1 | Greeting with first name | `?name=` in URL | Same link format as the original: `?name=&phone=&exec=&t=` (plus optional `&store=`). Details are cleaned on the server and written to the sheet with the response | — | Tested | **Unchanged link format** at the owner's request |
| A2 | Founder line | constant | `FOUNDER_LINE_ENABLED`, `FOUNDER_NAME`; translated ×4 | env | Tested | Same text, now configurable |
| A3 | NPS 0–10 with anchors | emoji buttons, red/amber/green | Same look: original emoji per score with red/amber/green number badges (badge colours deepened slightly for contrast); anchors kept; emoji are hidden from screen readers and every button has a text label | — | Tested (screenshots 320–1440) | Restored to the original look at the owner's request |
| A4 | Score captured immediately | `no-cors` POST | `POST /api/feedback/score` → signed `score` action; real acknowledgement; a changed score is re-sent (versioned) | Apps Script | Tested (mock + unit); Untested-live | Fixes R2 and R6 |
| A5–A8 | Segment branching and question order | `skip()` | `src/lib/questionnaire/engine.ts`: `questionPath()` gives the identical order | — | Tested (questionnaire.test.ts) | **Unchanged** |
| A9 | Note per segment, optional, Skip & submit | textarea | Same wording; "Submit feedback" and "Skip & submit" as in the original | — | Tested | Unchanged |
| A10 | Testimonial consent | **pre-ticked** | **Unticked**, enabled only once a note is typed; scope stored in "Consent Scope" | — | Tested | R5: opt-in consent |
| A11 | Back + progress | stack; "n of 6" | Back with a stale-answer purge (`pruneAnswers`); progress shows the honest range "1 / 5–6" until the branch is known | — | Tested | R6 |
| A12 | Auto-advance | 380 ms | ~260 ms after a tap, then the original 320 ms slide-in; a "Continue" link appears when revisiting an answered question; reduced motion respected | — | Tested (screenshots) | Motion system per brief |
| A13 | Executive from URL, validated against a list | `?exec=` + `EXECUTIVES` | `?exec=` from the link; if the optional `EXECUTIVES` env list is set, unknown names are dropped (as the original) | env | Tested | Staff list kept server-side, not in the page |
| A14 | Google Form submission | browser `no-cors` POST | Optional server-side copy (`GOOGLE_FORM_MIRROR`, **off** by default); the sheet itself is the record | Google Form | Unit-tested format | The new sheet replaces the Form's answer sheet |
| A15 | Pipe summary to "Customer Remarks" | client string | `legacySummary()`, byte-identical format, built server-side from pruned answers | — | Tested | Unchanged format; also writes structured columns |
| A16 | Thank-you per segment; 24 h callback promise | hard-coded | Original messages ×4 languages, except the callback reply: "Our team will reach out to you soon to make it right" (no time promised) | — | Tested | Owner's decision |
| A17 | Thank-you gift (≥ 7) | constant | **Removed.** Replaced by a personal note for everyone: their words will be read personally by the Director | — | Tested | Owner's decision: nothing is given free |
| A18 | Google review link (promoters only) | constant | Same: shown for 9–10 when `GOOGLE_REVIEW_URL` is set; per-branch URLs supported | env | Tested | Unchanged |
| A19 | WhatsApp referral + offer | promoters | Promoters only, plain recommendation, **no reward wording**; nothing is sent automatically | env | Tested | Owner's decision |
| A20 | "Done" memory, `?reset` | localStorage per device | Same per-reference memory (`mk_fb_<ref>`) and `?reset=1`; the sheet also refuses a second completion for the same ref; an unfinished questionnaire is restored from a local draft | — | Tested | Unchanged, plus server-side lock |
| A21 | Link without `?t=` | Form only | Saved to the sheet as its own row (keyed by a browser-generated id, so retries never duplicate) | Apps Script | Tested | Now stored in the sheet too |
| A22 | Footer branches | constant | `BRANCHES` in `src/config/business.ts` | — | Tested | Confirm the list (REFERENCE_AUDIT §4) |
| — | Dormant `exec`, `remarks`, `details`, 5-point scale, unused Form entries | dead code | **Not activated** | — | — | Brief: do not activate dormant features |
| — | English only | — | en / hi / gu / mr; switching keeps answers; `<html lang>` per language | — | Tested (i18n.test.ts, screenshots) | Native review pending (TRANSLATIONS.md) |

## Apps Script

The original script (WhatsApp sending through DoubleTick, reminders, alert e-mails and WhatsApp alerts, hot-lead e-mails) is **not used**. At the owner's request the new `apps-script/Code.gs` only stores data: it contacts nobody and has no phone numbers or e-mail addresses in it.

| What | New `apps-script/Code.gs` | Testing status |
|---|---|---|
| Sheet setup | Creates the "Responses" tab with headers on the first request (and "Callback Log" on the first dashboard callback update); adds missing columns, never moves existing ones; no setup function to run | Tested (simulated Google services); **Untested-live** |
| Score on first tap | Row created or updated; Result + row colour (red/amber/green as original); versioned so late requests cannot overwrite newer answers; "Score History" | Tested (simulated); **Untested-live** |
| Final answers | Structured columns + the original pipe-joined "Customer Remarks"; Lead Priority (original HOT/WARM rule); "Callback Requested" = YES, "Callback Status" = Pending | Tested (simulated); **Untested-live** |
| One response per link | One row per `?t=` reference (or per browser submission without one); "Completed At" locks the row | Tested (simulated); **Untested-live** |
| Security | Signed requests only (HMAC-SHA256, ±5 min, one-time nonce); free text stored as text (no formulas) | Tested (simulated); **Untested-live** |
| Dashboard | `dashboard` (all rows) and `callback` (status + audit log) actions | Tested (simulated); **Untested-live** |

## Visual design

The customer page follows the original page's look at the owner's request: grey top strip, MK JEWELS wordmark with the black strip, "RATE YOUR *Experience*" (Playfair + Italianno), grey question card, emoji scales and tiles, and the "Thank *You*" screen. Additions: a language switcher in the top strip and visible keyboard focus.

## Not carried over (with reason)

| Item | Reason |
|---|---|
| `maximum-scale=1` | Blocks zoom (WCAG 1.4.4) |
| Staff names list in the browser | Optional `EXECUTIVES` list is checked on the server instead |
| WhatsApp sending, reminders, alert and lead e-mails | Not wanted: the job ends when the response is in the sheet |
