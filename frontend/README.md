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
- `src/sync/`: Google sign-in (loaded at runtime from Google) and the "BUMs Data" sheet sync.
- `src/test/setup.ts`: test setup (jest-dom, fake IndexedDB).
- `vite.config.ts`: Vite, Tailwind, PWA and Vitest settings.

## How it works

Every entry is saved to IndexedDB on the device first, so logging works offline. Balances are calculated from the ledger, never stored. With a client ID set, the app opens on a Google login screen, again after every reload or reopen; offline you can tap "Continue offline". Only a tap on a sign-in button opens Google: after about an hour sync pauses ("Sign in to sync") until you tap Settings > "Sign in again". Logging in syncs the data to a "BUMs Data" sheet in your Drive, so your phone and laptop share it. Sync runs when the app opens, when you come back to it, when you reconnect, 2 seconds after any change, and when you tap Sync now. Changes made offline wait on the device (the pink dot top-right shows how many) and upload later. Sync never deletes rows on either side; when both sides changed a row, the newer change wins.

## Settings (.env)

| Variable | What it is |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth Web client ID. See the root README, Step 2. Leave it empty to use the app offline only; Settings then shows "Add VITE_GOOGLE_CLIENT_ID to .env". Restart `pnpm dev` after changing it. |

The app asks only for the `drive.file` permission: it can see the sheet it created, nothing else in your Drive. The sign-in token stays in memory and is never saved.

## Put it online

Live: https://bums-kvfg.onrender.com (Render static site `bums`, root `render.yaml`). Push to `main` to redeploy. Render provides pnpm from `packageManager`, so the build command is `pnpm install --frozen-lockfile && pnpm build` (no `corepack enable`).

## Common problems

- **Google sign-in popup closes with an error:** your current URL is not in the OAuth client's Authorized JavaScript origins.
- **Settings says "Add VITE_GOOGLE_CLIENT_ID to .env":** copy `.env.example` to `.env`, paste your client ID, then restart `pnpm dev`.
- **"The Google popup was blocked":** allow popups for this site, then tap the sign-in button again.
- **Pink dot stays on ("N waiting to sync"):** your sign-in expired or you are offline. Open Settings and tap Sign in again or Sync now. Nothing is lost while it waits.
- **"rows in the sheet could not be read":** a cell in the BUMs Data sheet was edited by hand into an invalid value (for example a decimal amount). Fix or delete that row in the sheet; BUMs skips it until then.
- **Old version keeps showing:** the PWA caches files; close every BUMs tab and reopen it.
