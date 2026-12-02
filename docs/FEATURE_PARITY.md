# Feature parity — original → new

Status legend:
- **Tested**: covered by automated tests (`npm test`) and/or exercised in the browser against the mock backend.
- **Untested-live**: implemented, but not yet run against the real Google services (Apps Script, Google Form, Google OAuth, DoubleTick). Nothing in this project has been run against live services. See DEPLOYMENT.md §12 for the staging test plan.

IDs refer to `docs/REFERENCE_AUDIT.md`.

## Customer page

| ID | Original feature | Original implementation | New implementation | Dependencies | Testing status | Change / justification |
|---|---|---|---|---|---|---|
| A1 | Greeting with first name | `?name=` in URL | Server looks up the visit by opaque token and passes **first name only** | Apps Script `lookup` | Tested (mock); Untested-live | PII is removed from the URL (R1) |
| A2 | Founder line | constant | `FOUNDER_LINE_ENABLED`, `FOUNDER_NAME`; translated ×4 | env | Tested | Same text, now configurable |
| A3 | NPS 0–10 with anchors | emoji buttons, red/amber/green | Same look: original emoji per score with red/amber/green number badges (badge colours deepened slightly for contrast); anchors kept; emoji are hidden from screen readers and every button has a text label | — | Tested (screenshots 320–1440) | Restored to the original look at the owner's request |
| A4 | Score captured immediately | `no-cors` POST | `POST /api/feedback/score` → signed `score` action; real acknowledgement; a changed score is re-sent (versioned) | Apps Script | Tested (mock + unit); Untested-live | Fixes R2 and R6 |
| A5–A8 | Segment branching and question order | `skip()` | `src/lib/questionnaire/engine.ts`: `questionPath()` gives the identical order | — | Tested (questionnaire.test.ts) | **Unchanged** |
| A9 | Note per segment, optional, Skip & submit | textarea | Same wording. "Skip & submit" appears only once something is typed, and the primary button always reads "Submit feedback" | — | Tested | Clearer action labels |
| A10 | Testimonial consent | **pre-ticked** | **Unticked**, enabled only once a note is typed; scope stored in "Consent Scope" | — | Tested | R5: opt-in consent |
| A11 | Back + progress | stack; "n of 6" | Back with a stale-answer purge (`pruneAnswers`); progress shows the honest range "1 / 5–6" until the branch is known | — | Tested | R6 |
| A12 | Auto-advance | 380 ms | ~260 ms after a tap, then the original 320 ms slide-in; a "Continue" link appears when revisiting an answered question; reduced motion respected | — | Tested (screenshots) | Motion system per brief |
| A13 | Executive from URL, validated against a list | `?exec=` + `EXECUTIVES` | Executive is read **from the sheet row** server-side; URL `exec` is ignored and stripped | Apps Script | Tested (schema rejects `exec`) | Prevents tampering; no staff list in the browser |
| A14 | Google Form submission | browser `no-cors` POST | **Server-side mirror** after the response (`after()`), the same entries and formats (`legacyFormFields`); status recorded in "Form Mirror" | Google Form | Unit-tested format; **Untested-live** | Preserves the answers sheet (REFERENCE_AUDIT §6) |
| A15 | Pipe summary to "Customer Remarks" | client string | `legacySummary()`, byte-identical format, built server-side from pruned answers | — | Tested | Unchanged format; also writes structured columns |
| A16 | Thank-you per segment; 24 h callback promise | hard-coded | Same messages ×4 languages; timeframe shown **only** if `CALLBACK_COMMITMENT_HOURS` is set. Walk-ins (no phone) get an honest "please share your number in store" | env | Tested | R8. No promise the store has not approved |
| A17 | Thank-you gift (≥ 7) | constant | `THANKYOU_OFFER_ENABLED` (default **off**); when on, shown to **every** completed response | env | Tested | R7: not tied to the rating. Needs validation (DECISIONS.md) |
| A18 | Google review link (promoters only) | constant | Neutral "Review us on Google" for **every** customer, per-branch URLs supported, https Google domains only | env | Tested | R4: review gating removed |
| A19 | WhatsApp referral + offer | promoters | Promoters only. The offer wording appears only if `REFERRAL_OFFER_ENABLED` (default off); nothing is sent automatically | env | Tested | Referral is not review-related, so it stays segment-specific |
| A20 | "Done" memory, `?reset` | localStorage per device | Server is the source of truth (`state: completed` → "already submitted"); a local draft (no PII, 14 days) restores an unfinished questionnaire; `reset` is stripped | — | Tested (mock) | R9 |
| A21 | Walk-in (no link) | Form only | Walk-in responses saved to a new **"Walk-in Responses"** sheet, idempotent by a client UUID, plus the Form mirror; `WALKIN_ENABLED` | Apps Script | Tested (mock); Untested-live | The original wrote walk-ins to the Form only; now they are also visible in the dashboard |
| A22 | Footer branches | constant | `BRANCHES` in `src/config/business.ts` | — | Tested | Confirm the list (REFERENCE_AUDIT §4) |
| — | Dormant `exec`, `remarks`, `details`, 5-point scale, unused Form entries | dead code | **Not activated** | — | — | Brief: do not activate dormant features |
| — | English only | — | en / hi / gu / mr; switching keeps answers; `<html lang>` per language | — | Tested (i18n.test.ts, screenshots) | Native review pending (TRANSLATIONS.md) |

## Apps Script

| ID | Original | New (`apps-script/Code.gs`) | Testing status | Change |
|---|---|---|---|---|
| S1 | `setup()` columns + trigger | Same, plus 18 new columns appended to the **right** (existing columns never move), "Walk-in Responses" and "Callback Log" sheets; re-runnable | **Untested-live** | Additive |
| S2–S4, S6, S7, S13 | Automation loop, debounce, sending hours, reminders, DoubleTick, test, stop | **Unchanged logic** | **Untested-live** | DoubleTick key read from Script Properties (G1) |
| S5 | Link with name/phone/exec | `?t=<22-char opaque token>` (`LINK_FORMAT=opaque`, default); `legacy` reproduces the original | **Untested-live** | R1, R3 |
| S8 | First score → row, colour, status | `applyScore_()`: versioned; a later score updates the row and recolours it; the history is kept in "Score History" | **Untested-live** | G3 |
| S9 | Negative alert | Sent **once** per visit; a later change is noted in "System Note", never re-alerted | **Untested-live** | Avoids duplicate alerts |
| S10 | Details write, callback text | Same columns and values (`CALLBACK_SHEET_TEXT` keeps 'YES – call within 24h' unless changed); "Callback Status" = Pending | **Untested-live** | G7 |
| S11–S12 | Lead priority, hot-lead e-mail, details e-mail | Unchanged; the hot-lead e-mail notes "not marketing consent" | **Untested-live** | — |
| — | Unauthenticated `doPost` | Signed v2 API (HMAC-SHA256, ±5 min, one-time nonce); the legacy form-encoded path is kept behind `LEGACY_ENDPOINT_ENABLED` for cached old pages | Signature format unit-tested on the Node side; **Untested-live** | G2 |
| — | No completion marker | "Completed At"; one completion per visit; partial = score only | Tested (mock); Untested-live | G4 |
| — | Formula injection | `safeText_()` on every free-text cell; CSV export uses `safeCell()` | Tested (CSV) | G6, R13 |
| — | — | `dashboard` action (canonical rows, tokens never returned), `callback` action with audit log, `mirror` status | Untested-live | New |

## Visual design

The customer page follows the original page's look at the owner's request: grey top strip, MK JEWELS wordmark with the black strip, "RATE YOUR *Experience*" (Playfair + Italianno), grey question card, emoji scales and tiles, and the "Thank *You*" screen. Additions: a language switcher in the top strip, a privacy note in the footer, and visible keyboard focus.

## Not carried over (with reason)

| Item | Reason |
|---|---|
| `maximum-scale=1` | Blocks zoom (WCAG 1.4.4) |
| Staff names list in the browser | Executive comes from the sheet row |
