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
- `src/App.tsx` — routes, RequireSetup gate, AppLayout
- `src/index.css` — Tailwind import, Inter Tight, palette tokens: white mist ink pink plum blush
- `src/test/setup.ts` — jest-dom + fake-indexeddb
- `src/app.test.tsx` — smoke test

## frontend/src folders
- `data/` — Dexie db, types, money, ledger math (balances, freeToSpend), repo (append-only add/void/edit, chain-aware), seed
- `hooks/useLiveData.ts` — liveQuery hooks for every table
- `components/` — item-icons (drawn icon set, old-emoji map), ItemIcon, IconPicker, AppLayout (nav, + sheet, sync dot), Sheet, AddSheet + forms/, PresetGrid, PinnedJars, TradeoffCard, JarEditor, BigAmount, StackCard, CardStack, PillBar, UndoBar
- `screens/` — *Screen.tsx: Home, Activity, Jars, Insights, Accounts, AccountDetail, CheckIn, Settings, Setup (exports RequireSetup)
- `features/` — tradeoff (alerts), checkin (due/streak/recap), ics (calendar reminder), backup (export/import + validation)
- `sync/` — Google sign-in (GIS, drive.file, token in memory), google-fetch wrapper, sheets API, row (de)serialize, sync engine, status dot
