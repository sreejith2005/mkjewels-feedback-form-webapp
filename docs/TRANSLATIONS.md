# Translations

Languages: English (`en`, source), Hindi (`hi`), Gujarati (`gu`), Marathi (`mr`). Dictionaries live in `src/lib/i18n/<code>.ts`. TypeScript enforces that every language has every key, and `tests/i18n.test.ts` checks placeholders and non-empty values.

> **Status: machine-assisted, not yet reviewed by native speakers.** Have a fluent staff member in each language read every string in context (run the app, switch language on each question) before go-live. Corrections are edits to one file each; no code changes are needed.

## Principles used

* Respectful register: Hindi **आप**, Gujarati **આપ**, Marathi **तुम्ही** (warm-polite, as used in retail; switch to **आपण** if MK Jewels prefers a more formal tone).
* Everyday words customers actually use: "फ़ीडबैक/प्रतिभाव/अभिप्राय", "स्टोर", "कॉल/ફોન/फोन". No literal translations of idioms.
* Brand and product names stay in Latin script: **MK Jewels**, Google, Instagram, WhatsApp.
* Numbers stay Western Arabic (0–10), as in store signage and on phones.
* The **sheet always receives English canonical values** (e.g. `Staff & service`) whatever the customer's language, so reports keep working. The customer's own note is stored exactly as typed, and the "Language" column records the language.

## Strings to check first (highest impact)

| Key | English | Why it matters |
|---|---|---|
| `questions.nps` | How likely are you to recommend MK Jewels to a friend or family member, based on your experience? | The NPS question must keep its meaning ("recommend", 0–10) to stay comparable |
| `scale.low` / `scale.high` | Not at all likely / Extremely likely | Scale anchors |
| `questions.issue`, `options.issue.*` | What went wrong… | Sensitive tone for unhappy customers |
| `questions.callback`, `thanks.detractorCallback*` | …store manager to call you and make it right | A promise; must not over-promise |
| `consent.label` | MK Jewels may share my words with my first name | **Consent wording**: must be unambiguous in every language |
| `privacy.*` | How we use your feedback | Data-use notice |
| `thanks.referralMessage*` | WhatsApp message the customer sends to a friend | Sent in the customer's name |
| `intro.founder` | Every response is personally read by our founder, Ram Raimalani. | Name spelling in each script |

## Review checklist

- [ ] Hindi reviewed by: ________ date: ______
- [ ] Gujarati reviewed by: ________ date: ______
- [ ] Marathi reviewed by: ________ date: ______
- [ ] Consent and privacy wording approved by the owner in all four languages
- [ ] Long strings checked at 320 px width (no clipping; `npm run screenshots lang`)

## Adding a language

1. Copy `en.ts` to `<code>.ts` and translate it.
2. Add the code to `LANGS` and `DICTIONARIES` in `src/lib/i18n/index.ts`.
3. If it uses a new script, add a font with its `unicode-range` in `src/app/layout.tsx`.
4. Run `npm run check`.
