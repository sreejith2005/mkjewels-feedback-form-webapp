# Decisions that need MK Jewels' approval

These are business, legal or customer-facing promises. Engineering has set a safe default for each; the owner should confirm or change it before go-live. Each one is one environment variable or one text edit.

| # | Decision | Default now | Why this default | Setting |
|---|---|---|---|---|
| D1 | **Callback time promise.** The original said "will call you within 24 hours" | **No timeframe**: "Your request for a call has been recorded and shared with our store team" | A promise customers hold you to. Turn it on only if store managers can reliably meet it, including Sundays and holidays | `CALLBACK_COMMITMENT_HOURS=24` |
| D2 | **Thank-you offer** "FREE jewellery cleaning & polish" | **Off** | Original showed it only to scores ≥ 7, an incentive tied to a good rating. If enabled, it is now shown to **every** completed response. Confirm the stores honour it, how staff verify it, and any expiry | `THANKYOU_OFFER_ENABLED=true` |
| D3 | **Referral reward** "a special welcome gift on their first purchase" | **Off** (the plain referral button stays on) | The customer sends this message in their own name; the gift must exist and staff must know about it | `REFERRAL_OFFER_ENABLED=true`, `REFERRAL_ENABLED` |
| D4 | **Google review link** | Shown to **everyone**, neutral wording, no incentive | Google's policy forbids asking only happy customers ("review gating") and offering incentives for reviews. The original gated it to 9–10 | `GOOGLE_REVIEW_URL(S)` |
| D5 | **Testimonial consent** | Unticked; only for promoters who typed a note; scope "words with first name" | Pre-ticked boxes are not valid consent. Responses collected before the upgrade carry `[OK to share]` from a pre-ticked box: the dashboard flags them "pre-upgrade consent". Re-confirm before using them | text in i18n `consent.label` |
| D6 | **Founder line** "Every response is personally read by our founder, Ram Raimalani." | On (as original) | Keep it only if it remains true | `FOUNDER_LINE_ENABLED`, `FOUNDER_NAME` |
| D7 | **Occasion follow-up** | Dashboard shows "Feedback is not marketing consent" | Customers mentioned an occasion while giving feedback; they did not opt in to marketing. Contact them according to MK Jewels' customer-contact policy and the DPDP Act, 2023 | — |
| D8 | **Walk-in feedback** at `/` | On (as original) | Anonymous; no phone, so callbacks for walk-ins ask the customer to give their number in store | `WALKIN_ENABLED` |
| D9 | **Link expiry** | Never (as original) | Consider 30 days to limit old links being forwarded | Script Property `LINK_EXPIRY_DAYS` |
| D10 | **Google Form mirror** | On | Keeps the original Form response sheet complete. Switch off only when nothing depends on it | `GOOGLE_FORM_MIRROR` |
| D11 | **Data retention** | Not automated | Decide how long to keep phone numbers and remarks in the sheet; the privacy note tells customers their answers are used to improve their experience | process |
| D12 | **Branch list** in the footer | Bandra · Lokhandwala · Zaveri Bazaar · Ahmedabad (from the original) | Confirm against the current mkjewels.in store list | `src/config/business.ts` |
| D13 | **Translations** | Machine-assisted | Native review required (TRANSLATIONS.md) | — |
| D14 | **Custom domain** `feedback.mkjewels.in` | Not configured | Needs DNS access (DEPLOYMENT.md §11) | — |
