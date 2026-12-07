# Settings MK Jewels may want to confirm

The page now matches the original wherever the owner asked for that. Each item below is one environment variable or one text edit.

| # | Item | Now | Setting |
|---|---|---|---|
| D1 | **Callback promise** "Our store manager will call you within 24 hours to make it right." | On, 24 hours (as original) | `CALLBACK_COMMITMENT_HOURS` (blank = no timeframe) |
| D2 | **Thank-you gift** "FREE jewellery cleaning & polish" | Scores 7–10 (as original) | `THANKYOU_OFFER_ENABLED` |
| D3 | **Referral with welcome gift** | Scores 9–10 (as original) | `REFERRAL_ENABLED`, `REFERRAL_OFFER_ENABLED` |
| D4 | **Google review button** | Scores 9–10 (as original), only if a link is set. Note: Google's review policy discourages asking only happy customers | `GOOGLE_REVIEW_URL(S)` |
| D5 | **Testimonial consent** | Unticked box, shown once a note is typed (the original was pre-ticked, which is not valid consent) | text in i18n `consent.label` |
| D6 | **Founder line** "Every response is personally read by our founder, Ram Raimalani." | On (as original) | `FOUNDER_LINE_ENABLED`, `FOUNDER_NAME` |
| D7 | **Staff list** for `exec` | Not set: any name in the link is stored | `EXECUTIVES` |
| D8 | **Notifications** | None. No WhatsApp, e-mail or reminders; the sheet is the end of the process | — |
| D9 | **Data retention** | Not automated | Decide how long to keep phone numbers and remarks in the sheet |
| D10 | **Branch list** in the footer | Bandra · Lokhandwala · Zaveri Bazaar · Ahmedabad (from the original) | `src/config/business.ts` |
| D11 | **Translations** | Machine-assisted | Native review (TRANSLATIONS.md) |
