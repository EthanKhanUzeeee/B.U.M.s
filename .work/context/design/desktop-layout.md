# Desktop layout (dark spec, updated T025)

Applies from Tailwind `md` (sidebar) and `lg` (>=1024px, dashboards). Below `lg` Home keeps the mobile layout.
Style: `ui-spec.md` (dark tiles, labels + numbers, 1px hairlines, one pink accent). Reference: `ref-1.png`.

## Shell (md and up)
- Sidebar 248px, fixed, `bg-canvas`, 1px `fg/10` right hairline. Wordmark "BUMs" 32px bold.
- Nav: Home, Activity, Jars, Insights, Accounts, Settings. Active = `raised` pill with `fg` text; inactive `fg/60`, hover `raised`.
- "+ Add" is the one pink button; sync status sits at the bottom.
- Content max 1120px, 40px side padding. Add sheet is a centered dialog.

## Home dashboard (lg and up)
```
lg (3 cols)                      xl (2fr 1fr 1fr 1fr)
[ Free to spend (hero, 72px) ]   [ Free (56) ][ Total ][ Spent today ][ Saved in jars ]
[ Total ][ Spent today ][ Saved ]
[ 7-day chart (2) ][ Jars (1) ]  [ 7-day chart (2) ][ Pinned jars (2) ]
[ Check-in ]                     [ Check-in ]
[ Recent activity ]              [ Recent activity (2) ][ One-tap presets (2) ]
[ One-tap presets ]
```
- Stat tiles: mono label + one number each. Saved in jars = sum of non-archived jar balances.
- Chart: last 7 local days of spending, diagonal-striped bars on `raised`; today's bar is pink (the screen's one highlight).
- Pinned jars: reuses `PinnedJars` in a single column; no tile shown when nothing is pinned (chart then spans the row).
- Recent activity: last 5 live entries, 56px rows, hairline dividers, mono amount right, "View all" links to Activity.
- Wrappers use `lg:contents` so mobile DOM order and test ids are unchanged; chart, recent activity and the saved tile are `hidden lg:block`.

## Breakpoints
- `md` (>=768px): sidebar, centered add dialog, Home shortcut row hidden.
- `lg` (>=1024px): multi-column screens (Home dashboard, Activity toolbar, Insights, grids).
- `xl` (>=1280px): 3+ column grids.
