# BUMs

Personal peso budget app for one college student: one-tap logging, unified balances across cash/bank/e-wallets, goal jars with trade-off alerts, and an evening check-in. Plan: `.work/plan.md`. Data shapes: `.work/api-contract.md`.

## Stack
- Frontend only: React + Vite + TypeScript + Tailwind v4, pnpm, Vitest, Prettier, oxlint.
- Extras (approved): vite-plugin-pwa, Dexie, React Router, @fontsource-variable/inter-tight, Google Identity Services + Sheets API (loaded at runtime).
- No backend.

## Database
- On-device: Dexie (IndexedDB), offline-first.
- Sync target: one Google Sheet "BUMs Data" in the owner's Drive, `drive.file` scope, Google sign-in (OAuth Testing mode, owner only).

## Commands (run in `frontend/`)
- Dev: `pnpm dev` (preview name `bums`, port 5173)
- Lint: `pnpm lint` · Typecheck: `pnpm typecheck` · Test: `pnpm test` · Build: `pnpm build`
- All checks: `pnpm check`

## Deploy
- Live: https://bums-kvfg.onrender.com — Render static site `bums` (Blueprint `render.yaml`), auto-deploys from `main`.
- Render env: `VITE_GOOGLE_CLIENT_ID` (sync: false). OAuth origins: localhost:5173 and the Render URL.

## Design
- No Figma. Design rules: `.work/context/ui-spec.md` (built from `Agents/WebAgent/design-profile.md`, 2026-12-14). References: `.work/context/design/references.md`.
- Dark only: canvas #0B0B0C, tile #17171A, raised #232328, fg #F5F5F7, one accent pink #DF3EB8 (main action, progress, one highlight per screen; never small text).
- The old light palette (white, mist, plum, blush) is retired; screens move to the dark spec through polish tickets.

## Repo format
- Branch `main` only.
- Commits are plain imperative sentences with no prefix ("Add jar screen").
- Every folder has its own README with the sections in the WebAgent `repo-format.md`.
- Update the matching README and `.env.example` in the same change as the code.
- Database scripts go in `sql/` (none: this project uses Google Sheets).
