# BUMs UI spec (read by every builder) — from `Agents/WebAgent/design-profile.md`, 2026-12-14

- Stack: React 19 + Vite + TypeScript + Tailwind v4 (tokens in `frontend/src/index.css` `@theme`), React Router, Dexie.
- Mood: premium, bold, sci-fi clean. Dark only. References: `design/references.md` (ref-1..3 liked, ref-4..5 "AI slop" to avoid), `design/reference-bankease.webp` for big numbers and headlines (style only, never copy brands).
- Fonts: Space Grotesk (`font-sans`, all text) + JetBrains Mono (`font-mono`, labels and list amounts) via @fontsource (owner-approved 2026-12-14; replaces Inter Tight).
- Type scale (px, nothing else): 12 label · 14 body small · 16 body · 20 section · 32 title · 56 hero (72 at `lg`). Bold 700 only at 32+, 500 at 16-20, 400 body. Tracking -0.03em at 32+.
- Labels: `font-mono` 12px UPPERCASE, tracking +0.08em, `text-fg/60`. Numbers: `tabular-nums` everywhere; money hero = huge integer, centavos same size at 50% opacity (no pink cents).
- Spacing (px, nothing else): 4, 8, 12, 16, 24, 32, 48, 64. Tile padding 16-24, tile gaps 12-16, section gaps 32-48. Screen padding 16 mobile, 32-48 desktop. Tap targets ≥ 44px.
- Colors (token → role):
  - `canvas` #0B0B0C page (not `base`: it clashes with `text-base`) · `tile` #17171A cards/tiles · `raised` #232328 sheets, hover, selected.
  - `fg` #F5F5F7 text (secondary `fg/60`, muted `fg/40`) · `line` = `fg/10` hairlines.
  - `pink` #DF3EB8 — the only accent: + Add / main action, progress fills, one highlight per screen. Never small text, never gradient.
  - `block` #E6E6E8 light-grey color block (ink text) for jars, with `pink` and `canvas`+hairline blocks.
  - `ink` #111111 text on light blocks. Status dots: `ok` #3FB37F, `warn` #E0A33A, `bad` #E5484D (dot + text only). Signed entry rows: whole row tinted 15% `ok` for `+`, 15% `bad` for `−`, none if unsigned (`amountHighlight`); amount text `ok`, `bad-bright` #FF7A7F or `fg` (`amountTone`) (owner, 2026-12-23).
  - Retired: `plum`, `blush`, `mist`, `white` backgrounds.
- Shape: tiles `rounded-[20px]` (16 on small tiles), inputs/buttons 12px, chips and nav pills full. No shadows: depth = canvas → tile → raised. Tiles filled, no border; inputs, lists and dividers 1px `line`.
- Icons: drawn SVG only, outline, 1.5px stroke, 20px (24 in nav), `currentColor`. Interface icons from `Icons.tsx`; accounts, categories, jars and one-tap items use `<ItemIcon>` and are chosen with `<IconPicker>`. No emoji anywhere (owner, 2026-12-23).
- Geometric accent: max one per screen (diagonal stripes as on chart bars, a thin rule, or a circle/arc in a jar block).
- Layout: dashboard tiles on all widths; exactly one hero per screen (Home: free to spend; Jars: total saved; Insights: month spent). Lists: 56px rows, label left, mono amount right, hairline dividers. Minimal text: labels + numbers, helper text behind a tap.
- Breakpoints: mobile single column (max 480px) + bottom nav. `md` ≥768px: sidebar 248px, add sheet as centered dialog. `lg` ≥1024px: desktop dashboard (stat tiles + chart + recent activity, see `design/desktop-layout.md`). `xl` ≥1280px 3-column grids.
- States: every interactive component designs default, hover (`raised`), pressed (`scale-[0.98]` + lighter), focus (2px pink ring, offset 2), disabled (40%), empty, loading, error.
- Motion: 150ms press/hover, 200-250ms sheets/fades/slides, ease-out; hero number counts up in 400ms. Skeletons in tile shapes for loading. Honor `prefers-reduced-motion`.
- Empty state: simple geometric graphic + one line + one button. Error: inline red-dot line, "IMPORT FAILED · Retry".
- Copy: telemetry voice ("LOGGED · ₱75 · FOOD"); buttons verb + thing ("Add expense", "Save jar"); English only; no emoji in app text.
- Reuse components in `frontend/src/components/`: ScreenHeader, BigAmount, StackCard, CardStack, PillBar, Sheet, UndoBar.
- Money is integer centavos; format with `formatPeso`/`splitPeso` from `src/data/money.ts`.

## Do / Don't (reviewer fails clear breaks)
- Do: one huge number per tile. Don't: several medium numbers fighting for attention.
- Do: depth from surface shade. Don't: shadows, glows or grey box inside grey box.
- Do: pink only on the main action, progress and one highlight. Don't: pink on icons, chips or text.
- Do: solid flat color blocks. Don't: gradients, gradient text or purple tints.
- Do: values from the type and spacing scales only. Don't: one-off sizes like 15px text or 22px gaps.
