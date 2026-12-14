# BUMs UI spec (read by every builder)

- Stack: React 19 + Vite + TypeScript + Tailwind v4 (tokens in `frontend/src/index.css` `@theme`), React Router, Dexie.
- Font: Inter Tight (default `font-sans`). Headings huge, bold, `tracking-tight leading-none`; small grey label (`text-ink/50`, ~15px) above each screen title.
- Colors (Tailwind names → roles):
  - `white` #FFFFFF — cards, sheet, sidebar.
  - `mist` #F5F5F7 — page background on desktop, "need" cards, hover.
  - `ink` #111111 — text, black pill buttons, active nav, selected chart bar.
  - `pink` #DF3EB8 — primary action (+ button, "+ Add"), progress fill, BigAmount cents. Large shapes only; never small text.
  - `plum` #6B123E — jar cards (white text), small pink-context text.
  - `blush` #F7EDF5 — "want" cards, trade-off card, hatched chart bars.
- Cards: radius ~28px (`rounded-[28px]`), stacked decks overlap ~24px (CardStack); sheet/dialog radius 32px.
- Spacing: screen padding 20px mobile, ~40px desktop; gaps 12–16px; tap targets ≥ 44px.
- Layout: mobile-first single column (max 480px) with bottom nav. At `md` (≥768px): left sidebar 248px, dialog-style add sheet, content max ~1120px. At `lg` (≥1024px): 2–3 column grids (see `design/desktop-layout.md`). Only add `lg:`/`xl:` variants for desktop; never change mobile.
- Reuse components in `frontend/src/components/`: ScreenHeader, BigAmount, StackCard, CardStack, PillBar, Sheet, UndoBar.
- Money is integer centavos; format with `formatPeso`/`splitPeso` from `src/data/money.ts`.
- Style reference: `.work/context/design/reference-bankease.webp` (style only, never copy brands or screens).
