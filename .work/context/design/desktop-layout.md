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
