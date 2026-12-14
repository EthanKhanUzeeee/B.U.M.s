# Desktop layout (owner-approved 2026-12-14): "Sidebar + columns"

Applies at Tailwind `lg` (≥1024px). Below `lg` the current mobile layout stays exactly as is.
Style reference stays `reference-bankease.webp` (huge tight headings, big rounded cards, black pill buttons, palette tokens).

```
┌────────┬──────────────────────────────┐
│ BUMs   │ Free to spend                │
│        │ ₱1,380.00                    │
│ Home   ├──────────────┬───────────────┤
│Activity│ Pinned jars  │ One-tap       │
│ Jars   │ [Laptop ███] │ ☕ 🚌 🍱 🧋    │
│Insights│              │ Spent today   │
│        │              │ Check-in card │
│ [+ Add]│              │               │
│Settings│              │               │
└────────┴──────────────┴───────────────┘
```

- Sidebar ~248px, fixed, white with a mist right border; wordmark "BUMs" big and bold; nav items Home, Activity, Jars, Insights, Accounts, Settings (active: ink pill with white text; inactive ink/60, hover mist); a big pink "+ Add" button; sync status at the bottom.
- Content area: mist page background, content max width ~1120px with generous padding (~40px); screen headers keep the huge tight style.
- The add sheet becomes a centered dialog (max ~520px, rounded 32px) instead of a bottom sheet.

## Breakpoints (owner decision 2026-12-14)
- `md` (≥768px): desktop shell — sidebar instead of bottom bar, add sheet as centered dialog, Home shortcut row hidden (sidebar has Accounts/Settings), "+ Custom" in the One-tap header, desktop Setup layout. Reason: Windows scaling/zoom and half-screen windows put laptops under 1024 CSS px.
- `lg` (≥1024px): multi-column screen layouts (Home 2 columns, Activity toolbar, Insights 2 columns, grids). Between 768 and 1023 screens are one wide column beside the sidebar.
- `xl` (≥1280px): 3-column grids, unchanged.
