# MK Jewels — Customer Experience Platform

A mobile-first customer feedback page (NPS 0–10 with branching follow-up questions, in English, Hindi, Gujarati and Marathi) and a private management dashboard, built with Next.js 16 for Vercel. Google Sheets and Apps Script remain the system of record.

| Path | What it is |
|---|---|
| `/?t=<token>` | Personalised feedback link (sent on WhatsApp by Apps Script) |
| `/` | Walk-in feedback (no link) |
| `/manage` | Management dashboard (Google sign-in, allowlist) |

## Quick start (local, demo data)

```bash
npm install
cp .env.example .env.local     # DATA_SOURCE=mock; add SESSION_SECRET and DEV_AUTH_EMAIL for the dashboard
npm run dev
```

Demo links: `/?t=demo-welcome`, `/?t=demo-partial`, `/?t=demo-complete`, `/?t=demo-expired`. All demo data is synthetic and labelled as such.

```bash
npm run check    # typecheck + lint + tests
npm run build
```

## Deploying

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. It covers the Apps Script upgrade (`apps-script/Code.gs`), Google sign-in, Vercel setup, production checks and rollback. Business decisions to confirm before go-live are listed in [docs/DECISIONS.md](docs/DECISIONS.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Audit of the original system](docs/REFERENCE_AUDIT.md)
- [Feature parity, original vs new](docs/FEATURE_PARITY.md)
- [Translations and review checklist](docs/TRANSLATIONS.md)

## Status

Tested with automated tests and against the in-memory demo backend. **Not yet tested against the live Google Sheet, Apps Script, Google Form, Google OAuth or DoubleTick.** Run the staging checklist in DEPLOYMENT.md §12 before production.

Measured locally (production build, demo data, 390 px phone emulation; not Lighthouse, not a real network):
- First contentful paint: ~0.75 s unthrottled, ~1.0 s on simulated slow 4G with 4× slower CPU.
- Cumulative layout shift: 0.
- About 300 KB transferred, 165 KB of it JavaScript.
