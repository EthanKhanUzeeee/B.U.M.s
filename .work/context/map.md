# Map: bums

Frontend-only PWA. Run everything from `projects/bums/frontend/`.

## Top level
- `CLAUDE.md` — purpose, stack, commands, design rules, repo format
- `README.md` — beginner setup steps (Google OAuth, run, deploy)
- `LICENSE` — MIT
- `.work/plan.md` — agreed concept (do not edit as a worker)
- `.work/api-contract.md` — data shapes, money in centavos, append-only ledger
- `.work/tasks/` — tickets T###.md · `.work/results/` — worker output (gitignored)
- `.work/context/design/reference-bankease.webp` — style reference for every frontend ticket

## frontend/
- `package.json` — scripts: dev, lint (oxlint), typecheck (tsc -b), test (vitest run), build, check
- `vite.config.ts` — react, tailwind v4, vite-plugin-pwa, vitest (jsdom, setup file)
- `.env.example` — VITE_GOOGLE_CLIENT_ID
- `src/main.tsx` — entry
- `src/App.tsx` — placeholder (to become router + layout)
- `src/index.css` — Tailwind import, Inter Tight, palette tokens: white mist ink pink plum blush
- `src/test/setup.ts` — jest-dom + fake-indexeddb
- `src/app.test.tsx` — smoke test

## Planned (from tickets)
- `src/data/` — Dexie db, types, ledger math, repos
- `src/components/` — shared UI (cards, amount, pill bar, sheet, undo bar)
- `src/screens/` — Home, Activity, Jars, Insights, Accounts, CheckIn, Settings, Setup
- `src/sync/` — Google sign-in + Sheets sync
