# MK Jewels — Customer Experience Platform

A mobile-first customer feedback page (NPS 0–10 with branching follow-up questions, in English, Hindi, Gujarati and Marathi) and a private management dashboard, built with Next.js 16 for Vercel. Responses are stored in a Google Sheet by a small Apps Script (`apps-script/Code.gs`) that creates its own tabs and sends nothing to anyone.

| Path | What it is |
|---|---|
| `/?name=…&phone=…&exec=…&t=…` | Feedback link, same format as the original page (all parameters optional) |
| `/manage` | Management dashboard (Google sign-in, allowlist) |

## Quick start (local, demo data)

```bash
npm install
cp .env.example .env.local     # DATA_SOURCE=mock; add SESSION_SECRET and DEV_AUTH_EMAIL for the dashboard
npm run dev
```

Try `/?name=Priya&phone=9876543210&exec=Asha&t=DEMO1`. All demo data is synthetic.

```bash
npm run check    # typecheck + lint + tests
npm run build
```

## Deploying

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**: new Google Sheet + Apps Script (paste, set the secret, deploy), Google sign-in, Vercel variables, a test checklist and troubleshooting. Business decisions to confirm before go-live are listed in [docs/DECISIONS.md](docs/DECISIONS.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Audit of the original system](docs/REFERENCE_AUDIT.md)
- [Feature parity, original vs new](docs/FEATURE_PARITY.md)
- [Translations and review checklist](docs/TRANSLATIONS.md)

## Status

Tested with automated tests, the in-memory demo backend, and `apps-script/Code.gs` run against simulated Google services. **Not yet tested against a live Google Sheet, Apps Script deployment or Google OAuth.** Run the checklist in DEPLOYMENT.md §6 before sending links.

Measured locally (production build, demo data, 390 px phone emulation; not Lighthouse, not a real network):
- First contentful paint: ~0.75 s unthrottled, ~1.0 s on simulated slow 4G with 4× slower CPU.
- Cumulative layout shift: 0.
- About 300 KB transferred, 165 KB of it JavaScript.
