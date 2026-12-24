# BUMs — plan (agreed 2026-12-13)

Status: concept agreed. Do not build until the user types "build".
Repo: https://github.com/EthanKhanUzeeee/BUMs.git

## Problem
A busy college student forgets to log spending, loses track of money split across cash, banks and e-wallets, forgets savings goals, and wastes money on impulse buys and fees.

## Audience
Just the owner (one user). All money in Philippine pesos (₱).

## v1 features
1. **Unified balance + transfer tracker**
   - Balances are computed from an append-only ledger, never stored.
   - Entry types: expense, income, transfer (with optional fee), jar add/withdraw, adjustment.
   - Transfers move money between accounts without counting as spending; fees count as spending and are tracked.
   - Accounts: cash, bank, e-wallet only. No reward points.
2. **One-tap presets + evening check-in**
   - Preset = name, emoji, category, default amount, default account.
   - Tap logs instantly; 5-second Undo/Edit bar. Long-press edits the preset.
   - Sorted by use; offers to update the default after repeated edits. "+ Custom" for one-offs.
   - Check-in (default 8:00 PM, user-set): 1) anything missed, 2) balance check for 1–2 longest-unchecked accounts (mismatch → "unlogged" adjustment), 3) day recap with a trade-off line.
   - Shown first after check-in time; one-tap calendar reminder (.ics); streak counter.
3. **Pinned goal jars + trade-off alerts**
   - Jars are earmarks: money stays in accounts. Home shows **Free to spend** = spendable total − jar reserves.
   - Jar: name, emoji/photo, target, optional deadline, suggested weekly amount. Withdraw needs a one-line reason.
   - Up to 3 pinned jars on Home.
   - Alerts fire after logging only, for Want categories, at ≥ ₱100 (user-set) or when daily wants pass ₱100; max 3/day.
   - Alert compares to the first pinned jar ("= 6% of Laptop, ~1 day later"), or to lunches if no jars. Buttons: Worth it / Regret.

## Later (v2)
- Perk hints (cashback/points rules per account, "missed perks").
- Push notifications. Reward points.

## v1 screens
Bottom nav: Home · Activity · **+** · Jars · Insights.
- **Home:** Free to spend (large), total balance, pinned jars, preset grid, check-in card, today's total.
- **Activity:** full ledger with filters (account, category, type).
- **+ sheet:** expense, transfer, income, jar entry, adjustment.
- **Jars:** list, create, edit, pin, add/withdraw.
- **Insights (weekly):** by category, wants vs needs, regretted, fees paid, check-in streak.
- Extra: Accounts (list + detail + Check balance), Check-in flow, Settings (presets, categories Need/Want, check-in time, reminder, alert threshold, backup), First-run setup.

## Design
- Style reference: `.work/context/design/reference-bankease.webp` (style only, not copied).
- Huge tight bold headings with small grey labels; stacked rounded cards; big balance with lighter cents; black pill action bar; bar charts with one solid black bar and hatched others.
- Palette: #FFFFFF #F5F5F7 #111111 #DF3EB8 #6B123E #F7EDF5.
  - Need cards: #F5F5F7 / #FFFFFF. Want cards: #F7EDF5 + light tints of #DF3EB8. Jar cards: #6B123E with white text.
  - #DF3EB8 for actions, highlights, progress fills (large shapes only; small pink-context text uses plum).
  - #111111 for text, pill bar, selected chart bar.
- Font: Inter Tight. Mobile-first; checked at 375px and 1440px.

## Data
- Google Sheets ("BUMs Data", created by the app in the owner's Drive). Only the app writes to it.
- Offline-first: entries saved on device first (IndexedDB), synced when online; pull on open, focus and pull-to-refresh. No live push.
- Append-only ledger, so no conflicts between phone and laptop; edits/undo are new entries that supersede old ones.
- Sync status indicator.

## Tech
- React + Vite + TypeScript + Tailwind; pnpm, Vitest, Prettier.
- Approved extras: vite-plugin-pwa, Dexie, Google Identity Services + Sheets API, Inter Tight, React Router.
- No backend. Sign in with Google, `drive.file` scope; OAuth app in Testing mode with only the owner's email.
- Hosting: Render static site.
- Owner setup once: Google Cloud project + OAuth client ID (guided at build time).

## Change 2026-12-24
- The owner removed Google sign-in and Google Sheets sync (T035). Data lives only on each device; move it with a backup file. This replaces the Data, Sync and Google lines above.
