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
- `src/index.css`: Tailwind import, font and palette tokens.
- `src/data/`: on-device database (Dexie) and balance math.
- `src/test/setup.ts`: test setup (jest-dom, fake IndexedDB).
- `vite.config.ts`: Vite, Tailwind, PWA and Vitest settings.

## How it works

Every entry is saved to IndexedDB on the device first, so logging works offline. Balances are calculated from the ledger, never stored. Signing in with Google syncs the data to a "BUMs Data" sheet in your Drive.

## Settings (.env)

| Variable | What it is |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth Web client ID. See the root README, Step 2. |

## Put it online

Render static site: build `pnpm install && pnpm build`, publish `dist`.

## Common problems

- **Google sign-in popup closes with an error:** your current URL is not in the OAuth client's Authorized JavaScript origins.
- **Old version keeps showing:** the PWA caches files; close every BUMs tab and reopen it.
