# Handoff

## Known issues
- 2026-12-14 10:57 T012 deepseek timeout (180 s), rebuilt by claude-builder

## 2026-12-14 T013–T017 (desktop review fixes, all built by deepseek-frontend)
- T013 Home: HomeScreen.tsx, PresetGrid.tsx, home.test.tsx (+ hub tweak: no double plus on desktop "+ Custom")
- T014 Activity: ActivityScreen.tsx, activity.test.tsx
- T015 Accounts/Jars: AccountsScreen.tsx, JarsScreen.tsx, jars.test.tsx
- T016 Insights: InsightsScreen.tsx, insights.test.tsx
- T017 Setup: SetupScreen.tsx (lg: full-page fixed overlay, nav is hidden on /setup)
- Checked in browser at 1366×768, 1440×900 and 375 px: no overflow, setup step 2 fits at 1440×900.
- Not checked: Home with extra presets, populated Insights week in the browser.
