# BUMs frontend

## Before you start: install these

- Node.js 26+ and pnpm (`corepack enable`).

## Run it

```powershell
pnpm install
```

```powershell
pnpm dev
```

Open http://localhost:5173. Run every check at once with:

```powershell
pnpm check
```

## Files

- `src/main.tsx`: app entry.
- `src/App.tsx`: routes and layout.
- `src/index.css`: Tailwind import, Space Grotesk and JetBrains Mono fonts, dark palette tokens (plus a temporary bridge for old color names).
- `src/data/`: on-device database (Dexie) and balance math.
- `src/test/setup.ts`: test setup (jest-dom, fake IndexedDB).
- `vite.config.ts`: Vite, Tailwind, PWA and Vitest settings.

## How it works

Every entry is saved to IndexedDB on the device first, so logging works offline. Balances are calculated from the ledger, never stored. There is no login and no server: data stays on the device, and phone and laptop do not share it. Settings > Backup exports a `.json` file and imports it on another device, replacing all data there.

## Put it online

Live: https://bums-kvfg.onrender.com (Render static site `bums`, root `render.yaml`). Push to `main` to redeploy. Render provides pnpm from `packageManager`, so the build command is `pnpm install --frozen-lockfile && pnpm build` (no `corepack enable`).

## Common problems

- **Old version keeps showing:** the PWA caches files; close every BUMs tab and reopen it.
