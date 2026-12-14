# Lessons

- [2026-12-13] [hub] [T003] Rule: Write follow-up tickets' file paths only after the earlier ticket passes, using real file names from git | Why: T002 named screens *Screen.tsx while T003-T006 assumed Setup.tsx etc. | Status: new
- [2026-12-14] [hub] [deploy] Rule: On Render, do not run `corepack enable` in buildCommand; Render already provides pnpm from packageManager | Why: /usr/bin is read-only (EROFS) and the build failed | Status: new
- [2026-12-14] [hub] [T011] Rule: When a mobile flex/grid row becomes a desktop column, reset cross-axis alignment at lg (e.g. lg:items-stretch) | Why: mobile items-end right-aligned the sidebar links | Status: new
- [2026-12-14] [deepseek-frontend] [T014] Rule: Keep one DOM node for a control that looks different per breakpoint when tests query it by role, and only split nodes for controls that change kind (e.g. chips vs select) | Why: duplicating a role="group" for mobile and desktop breaks getByRole with multiple matches in jsdom | Status: new
