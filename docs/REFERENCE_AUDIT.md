# Reference audit — original MK Jewels feedback system

Audited files (preserved unchanged in `reference/`, never served by the app):

| File | Role |
|---|---|
| `reference/MK-Jewels-Feedback-FINAL.html` | Single-page customer form (static HTML + inline JS, 446 lines) |
| `reference/MK-Jewels-Automation-FINAL.gs` | Google Apps Script bound to the visit sheet (457 lines) |
| `reference/brand-assets/*` | Logo images supplied by MK Jewels (5 files) |

> **Filename note.** The brief refers to `MK-Jewels-Feedback-FINAL(1).html` and `MK-Jewels-Automation-FINAL(1).gs`. The files in the repository had no "(1)" suffix. They are the same files and were moved into `reference/` byte-for-byte.

> **Hosting note.** `reference/` lives outside `public/`, is excluded from TypeScript and ESLint, and is never imported. Next.js does not serve it. Even so, **do not push `reference/` to a public repository** without review: it contains the staff names list (`EXECUTIVES`) and the Google Form ID.

---

## 1. System overview (as found)

```
Store staff add a row to the "Visits" sheet (name, phone, executive[, store])
        │  every 5 min (time trigger) — runAutomation()
        ▼
Apps Script assigns "Feedback ID" (MK + 8 hex) → sends WhatsApp template via DoubleTick
   link = FEEDBACK_PAGE_URL?t=<ID>&name=<full name>&phone=<10 digits>&exec=<executive>
        │  reminders at 24 h and 72 h; "No response" after 96 h; only 10:00–20:00 IST
        ▼
Customer opens the HTML page (hosted anywhere)
   • NPS tap  → POST (no-cors) to Apps Script {ref, score}           → sheet row updated, negative alert
   • Submit   → POST (no-cors) to Apps Script {ref, score, remarks…}  → details e-mail, hot-lead e-mail
              → POST (no-cors) to the Google Form (answers sheet)
   • localStorage mk_fb_<ID> marks "done" so a reopened link shows Thank You
```

## 2. Customer page — features

### Active

| # | Feature | Implementation |
|---|---|---|
| A1 | Personalised greeting "Dear <first name>," | `?name=` URL parameter |
| A2 | Founder trust line | `FOUNDER_LINE` constant |
| A3 | NPS 0–10, emoji per score, red/amber/green colouring, anchors "Not at all likely / Extremely likely" | `type:'nps'` |
| A4 | **Score sent immediately** on tap (partial capture → alerts even if the customer stops) | `sendScoreToSheet()` |
| A5 | Branching by segment: P 9–10, N 7–8, D 0–6 | `seg()`, `skip:only()` |
| A6 | Promoter path: loved → occasion → timing (if an occasion is chosen) → source → note + consent | `QUESTIONS` |
| A7 | Passive path: make10 → courtesy → occasion → timing → note | |
| A8 | Detractor path: issue → courtesy → callback → note | |
| A9 | Note wording per segment; optional; "Skip & submit" | `type:'text'` |
| A10 | Testimonial consent checkbox (promoters) — **ticked by default** | `A.consent !== false` |
| A11 | Back button (history stack); progress "n of N" (shows "of 6" before the score) | `hist`, `go()` |
| A12 | Auto-advance 380 ms after a tap | `advance()` |
| A13 | Executive taken from `?exec=` and validated against a hard-coded staff list | `EXECUTIVES` |
| A14 | Submission to Google Form (answers sheet): name/phone (defaults "Walk-in customer"/"Not provided"), exec, courtesy, recommend Yes/No (≥7), improve = `[Score X/10] [Ref R] summary` | `submitAll()` |
| A15 | Pipe-joined summary to the visit sheet: `Loved: … \| To make it 10: … \| Issue: … \| Callback: YES/No \| Occasion: … (timing) \| Heard via: … \| Note: … [OK to share]` | `submitAll()` |
| A16 | Thank-you messages per segment. Detractor + callback: "will call you within 24 hours" | `thanks()` |
| A17 | Thank-you gift (`THANKYOU_GIFT`) shown to scores ≥ 7 | `thanks()` |
| A18 | Google review button — **shown only to promoters (≥ 9)** | `thanks()` |
| A19 | WhatsApp referral with "welcome gift" offer — promoters | `thanks()` |
| A20 | "Done" memory in localStorage, `?reset=1` clears it | `store` |
| A21 | Walk-in mode: page works without `?t=` (no sheet write, Form only) | `REF` empty |
| A22 | Footer with branches "Bandra · Lokhandwala · Zaveri Bazaar · Ahmedabad" | |

### Dormant (code present, never reached) — **not activated**

| Feature | Why dormant |
|---|---|
| `type:'exec'` executive search picker | No question uses it |
| `type:'remarks'` chip picker (good/bad chips) | No question uses it |
| `type:'details'` name + mobile entry form | No question uses it |
| 5-point `five` scale | Only referenced by an unused branch |
| Form entries `purpose, welcome, jewelry, collection, found, billing` | Never asked; `found`/`billing` are appended only if set, which never happens |
| `Italianno` script font | Loaded for "You" in the thank-you title only |

### Defects and risks found

| # | Finding | Severity |
|---|---|---|
| R1 | **PII in the URL** (full name, phone, executive) → browser history, WhatsApp previews, referrers, analytics | High |
| R2 | `mode:'no-cors'` → the page **cannot know** whether a write succeeded; "Thank you" shows even on failure. The `catch` only fires for a network error | High |
| R3 | Anyone can POST any `ref`/`score` to the Apps Script URL (no authentication); IDs are only 32 bits | High |
| R4 | **Review gating**: Google review link only for 9–10 (against Google's review policy) | High |
| R5 | Consent checkbox **pre-ticked** (not valid opt-in consent) | High |
| R6 | Changing the score after going back is **not** sent again (only the first tap writes) → sheet ≠ final answer until submit. Answers from an abandoned branch can survive in `A` (e.g. `loved` after changing to a detractor) and enter the summary | Medium |
| R7 | Gift offered only to ≥ 7 — an incentive tied to the rating | Medium |
| R8 | "within 24 hours" promise is hard-coded, with no check that the store can meet it | Medium |
| R9 | Thank-you depends on localStorage per device; a second device can submit again (the sheet accepts it) | Low |
| R10 | `maximum-scale=1` blocks zoom (WCAG 1.4.4) | Medium |
| R11 | Emoji-only meaning, colour-only meaning on the scale, no focus styles, no `aria` | Medium |
| R12 | English only | — |
| R13 | `innerHTML` with question text; the remarks summary is never escaped for the sheet (formula injection on `=…`) | Medium |

## 3. Apps Script — features

### Active

| # | Feature |
|---|---|
| S1 | `setup()` adds 16 automation columns, styles the header, installs a 5-minute trigger |
| S2 | `runAutomation()` script lock; skips empty/finished rows; validates Indian mobiles (`formatPhone_`) |
| S3 | New-row debounce (`MIN_ROW_AGE_MINUTES`, Script Property `seen_<row>_<phone>`) so staff can finish typing |
| S4 | Sending window 10:00–20:00 IST, with a "Will send at 10:00" note |
| S5 | Feedback ID `MK` + 8 hex; link with name/phone/exec |
| S6 | Reminder 1 at 24 h, reminder 2 at 72 h, "No response" at 96 h |
| S7 | DoubleTick template send with error capture in "System Note" |
| S8 | `doPost`: find the row by ID; first score → Score, Rated At, Status "Responded" (stops reminders), Result, row colour |
| S9 | Negative (≤ 6) alert: WhatsApp template to manager numbers + HTML e-mail to the owner; result written to "Alert Sent" |
| S10 | Second POST (details): remarks, occasion, timing, shareable review, callback "YES – call within 24h" (red, bold) |
| S11 | Lead priority: HOT = wedding/engagement within 3 months or any occasion within 1 month; WARM = other occasions; HOT → e-mail to sales |
| S12 | Details e-mail for negative feedback with remarks/callback |
| S13 | `doGet` health message; `testWhatsApp()`; `stopAutomation()` |

### Defects and risks found

| # | Finding |
|---|---|
| G1 | DoubleTick API key stored in the source (`CONFIG.DOUBLETICK_API_KEY`). In the supplied file it is a placeholder; in a live copy it would be a secret in code |
| G2 | No authentication on `doPost` (see R3) |
| G3 | The score can never change after the first write (R6), and it is not versioned, so out-of-order requests are possible |
| G4 | No completion marker: impossible to tell "rated only" from "finished questionnaire" |
| G5 | No store/branch column by default (`COL_STORE` is optional and may be absent) |
| G6 | Free text written straight into cells (formula injection) |
| G7 | Callbacks have no status/owner/audit trail |

## 4. Brand assets

| File | Content | Used? |
|---|---|---|
| `WhatsApp Image 2026-06-24 at 13.01.41.jpeg` | **Official logo sheet** (several colourways of the MK JEWELS mark) | **Yes — the only source.** Cells are cropped and alpha-masked with flat brand colours (`scripts/build_brand_assets.py`); the mark's shape is not redrawn, distorted or given effects |
| `WhatsApp Image 2026-06-24 at 13.01.41 (1).jpeg`, `13.01.40*.jpeg` | Smaller/other versions of the mark | Reference only |
| `ChatGPT Image Nov 27, 2026, 12_22_09 PM.jpg` | **AI-generated image** (per its filename) | **Not used.** The brief forbids generated logos |

Colours were sampled from the official sheet and confirmed against mkjewels.in's computed styles: ink `#1A1A1A`, gold `#D9B774`.

**Website discrepancy:** the original footer lists *Bandra · Lokhandwala · Zaveri Bazaar · Ahmedabad*. Confirm the current branch list against mkjewels.in before go-live (`src/config/business.ts`, `BRANCHES`).

## 5. Data contracts that must not break

* Visit-sheet column names (`AUTO`) and the `Result` values `Negative/Neutral/Positive`.
* The `Status` lifecycle `Link sent → Reminder 1 sent → Reminder 2 sent → Responded | No response | Invalid phone | Stopped`.
* Option wording, including the en dash in "1–3 months" (lead-priority logic matches it).
* The pipe-joined remarks format (existing reports may parse it). The new app writes it unchanged.
* The Google Form entry IDs and the `improve` format `[Score X/10] [Ref R] …`.

## 6. Google Form

The Form's response sheet may feed existing reports, so the new app **keeps writing to it** (server-side, after the customer sees the confirmation) when `GOOGLE_FORM_MIRROR=true`, which is the default. The outcome is recorded per response in the new `Form Mirror` column (`OK` / `FAILED …` / `SKIPPED`). The dashboard counts failures. Switch the mirror off only after confirming nothing depends on that sheet.
