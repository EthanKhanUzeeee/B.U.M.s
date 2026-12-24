# Handoff

## Known issues
- 2026-12-14 13:02 T020 deepseek free usage limit reached (EXIT 1, 7 s), rebuilt by claude-builder
- 2026-12-14 10:57 T012 deepseek timeout (180 s), rebuilt by claude-builder

## 2026-12-14 T013–T017 (desktop review fixes, all built by deepseek-frontend)
- T013 Home: HomeScreen.tsx, PresetGrid.tsx, home.test.tsx (+ hub tweak: no double plus on desktop "+ Custom")
- T014 Activity: ActivityScreen.tsx, activity.test.tsx
- T015 Accounts/Jars: AccountsScreen.tsx, JarsScreen.tsx, jars.test.tsx
- T016 Insights: InsightsScreen.tsx, insights.test.tsx
- T017 Setup: SetupScreen.tsx (lg: full-page fixed overlay, nav is hidden on /setup)
- Checked in browser at 1366×768, 1440×900 and 375 px: no overflow, setup step 2 fits at 1440×900.
- Not checked: Home with extra presets, populated Insights week in the browser.

## 2026-12-14 T018–T019 (desktop shell from 768px, deepseek-frontend)
- T018: AppLayout.tsx, Sheet.tsx (lg: → md:)
- T019: HomeScreen.tsx, PresetGrid.tsx, SetupScreen.tsx (retry 1: Check-in wrapper md:block)
- Browser: 375 / 900 / 1440 ok, no page-level horizontal scroll; 1440 two-column layouts unchanged.
- Visual polish candidate: Home at 900px shows presets in 3 columns (sm:grid-cols-3) with the 4th tile alone on a second row.
- Known issue: jars.test "creates, edits, and archives a jar via JarEditor" flaked 2 of ~7 full runs (passes alone).

## T021 dark theme foundation (2026-12-14)
- Files: frontend/src/index.css (new tokens, fonts, temporary bridge white->tile, mist->raised, plum->block, blush->raised, ink->fg), BigAmount.tsx, ScreenHeader.tsx, package.json, pnpm-lock.yaml, README.md, src/app.test.tsx.
- Visual check: Home and Jars at 375px.

## T022 Home on the dark spec (2026-12-14)
- Files: HomeScreen.tsx, PresetGrid.tsx, PinnedJars.tsx; index.css + ui-spec + CLAUDE.md (token `base` renamed `canvas`: `text-base` also set color).
- Visual check: Home at 375px and 1440px.

## T023 Jars color blocks + T024 Activity rows (2026-12-14)
- Files: JarsScreen.tsx, StackCard.tsx, jars.test.tsx; ActivityScreen.tsx, PillBar.tsx, UndoBar.tsx, activity.test.tsx.
- Visual check: Jars at 375px; Activity at 375px and 1440px.

## T025 desktop Home dashboard (2026-12-14)
- Files: HomeScreen.tsx, AppLayout.tsx, app-layout.test.tsx, design/desktop-layout.md.
- Visual check: Home at 1440px and 1024px.
- Still on the temporary color bridge (old names): Insights, Accounts, AccountDetail, Settings, Setup, CheckIn, AddSheet + forms, JarEditor, TradeoffCard, Sheet. Next round: move them to the new tokens, then delete the bridge and restore ink #111111.

## T026 + T027 drawn icons replace emoji (2026-12-23)
- Files: new item-icons.tsx, ItemIcon.tsx, IconPicker.tsx, no-emoji.test.ts; every screen and form that showed an emoji; api-contract.md (`emoji` now holds an icon key, old rows keep their emoji).
- Visual check: Home, Activity, Jars, Accounts at 375px, 768px and 1440px.
- Known issue: jars.test.tsx can fail when several checks run at once; it passes alone and in the full suite.
- Still open: Sheet backdrop is a light grey wash (old `ink` color bridge).

## T028 empty space removed (2026-12-23)
- Files: AppLayout (content up to 1440px), PinnedJars, PresetGrid, and the Home, Insights, Settings, Jars, Activity, Accounts screens.
- Visual check: Home, Insights, Settings at 768px, 1024px and 1440px.

## T029 delete a jar (2026-12-23)
- Files: types.ts, sync/rows.ts, sync/sync-engine.ts, JarEditor.tsx, JarsScreen.tsx and tests; api-contract.md (new last jars column `deleted`).
- A deleted jar keeps its row (`archived` and `deleted` true) so sync cannot bring it back; its entries stay in Activity.
- Visual check: Jars at 375px, 768px and 1440px (edit sheet, confirm sheet, archived row).

## T030 delete an account + T031 more jar icons (2026-12-23)
- T030 files: types.ts, repo.ts (deleteAccount, restoreAccount), sync/rows.ts, AccountDetailScreen, AccountsScreen and tests; api-contract.md (new last accounts column `deleted`). Same marker pattern as jars; one-tap buttons move to a chosen account.
- T031 files: item-icons.tsx (24 new icons, 52 total), IconPicker.tsx (`expandable`), JarEditor, SetupScreen. Hub also set `color-scheme: dark` in index.css for scrollbars and date pickers.
- Visual check: Accounts detail and the jar editor (expanded) at 375px and 1440px.

## T032 green and red amounts (2026-12-23)
- Files: new components/amount-tone.ts; HomeScreen, ActivityScreen, AccountDetailScreen; ui-spec.md.
- Preview tip: opening http://localhost:5173 can open a Google sign-in window that blocks browser tools (that address is linked to Google). Test on http://[::1]:5173, which has its own sample data.

## T033 green and red entry rows (2026-12-23)
- Files: components/amount-tone.ts (`amountHighlight`), index.css (`bad-bright`), HomeScreen, ActivityScreen, AccountDetailScreen, ui-spec.md. Replaces T032's text-only rule.

## T034 login screen first, no popups while using the app (2026-12-23)
- Files: new screens/LoginScreen.tsx (RequireLogin), App.tsx, SettingsScreen.tsx, sync/google.ts, sync-engine.ts, use-sync.ts, SyncStatusDot.tsx and tests; frontend/README.md.
- Only a sign-in button opens Google. The token stays in memory (about 1 hour), so a reload shows the login screen; expiry mid-session only pauses sync.
- Not verified: a real Google login (needs the owner's account).

## T035 Google sign-in and Sheets sync removed (2026-12-24)
- Files: sync/ and LoginScreen deleted; App, main, AppLayout, SettingsScreen, READMEs, render.yaml, api-contract.md.
- Data lives only on each device; Settings > Backup moves it. The Dexie schema, `synced` and `deleted` fields are unchanged on purpose, so old data and backups still load.
- To revert, use git revert on the T035 commit; the sheet in Drive was not touched.
