# BUMs Desktop Layout Changes

Reviewed on December 14, 2026 at 1440 × 900. The review used the default setup with one Cash account, four starter presets, and no transaction history or jars. [Live site](https://bums-kvfg.onrender.com/)

## 1. Home · Highest priority

The balance sits at the upper left, while One-tap starts lower on the right. The shortcuts below them feel disconnected from both sections.

- Put **Free to spend** and **One-tap** side by side and align their top edges. Keep **Total** and **Spent today** directly under the main balance.
- Display the four default presets in a **2 × 2 grid**. Give each tile the same dimensions and place the preset name, amount, and edit button consistently.
- Move **+ Custom** into the One-tap header so it stays visible as the preset list grows.
- Keep **Settings** in the sidebar and remove the duplicate Home shortcuts for Settings and Accounts. Put **Check-in** near the balance.

**Done when** the balance, four starter presets, and **+ Custom** are visible together without scrolling at 1366 × 768 and 1440 × 900. Logging a preset and editing it still work as separate actions.

## 2. Activity filters and empty state

The three filter groups each begin with **All** and lack visible group labels. Category chips wrap into a tall column even when the results are empty.

- Place a compact toolbar above the transaction list with visible **Account**, **Category**, and **Type** labels. Use a dropdown for the eight categories and preserve the current filter behavior.
- Add a **Log a transaction** button to the first-use empty state that opens the existing entry flow.
- When filters hide existing transactions, show **No matching transactions** with a **Clear filters** action.

**Done when** the active filters are easy to identify and the page gives a relevant next action in both empty states.

## 3. Accounts and Jars actions

The **Add account** button stretches across the workspace beneath a single card. On Jars, the empty state sends users to a button across the page.

- Use compact **Add account** and **New jar** buttons in the same position in their page headers.
- In the empty Jars state, pair a short explanation with a **Create your first jar** button that opens the existing jar form.

**Done when** account and jar actions have consistent placement and a first-time user can create a jar directly from the empty state.

## 4. Insights without spending

The zero-spending chart takes up most of the left column. Week metrics appear as several loose lines on the right.

- Show a shorter chart placeholder with **No spending recorded this week** when the selected week has no spending. Keep the week picker available.
- Group Wants, Needs, Regretted, Fees paid, and Check-in streak under **Week summary**. Align labels on the left and values on the right.
- Show the full chart and category breakdown when spending data is available.

**Done when** a zero-spending week reads clearly and a week with data still exposes the chart, day selection, and category breakdown.

## 5. Desktop setup

The narrow account form is easy to follow. The starter presets fill a single tall column and push navigation below the fold.

- Keep the account form centered at a comfortable reading width. Give the starter-presets step room for a two-column grid.
- Name the steps **Add accounts**, **Choose presets**, and **Set a savings goal**. Keep the step count and progress indicator.
- Put **Back** and **Next** in a consistent action row. Keep **Skip** easy to find on the optional savings-goal step.

**Done when** all four starter presets and the next-step action fit at 1440 × 900 with the default setup, and the full setup flow still works with multiple accounts.

## Before merging

- Check desktop at **1366 × 768** and **1440 × 900**, then check a phone-width viewport for clipping and horizontal overflow.
- Test Home with the default presets and with additional presets. Test Activity, Insights, Accounts, and Jars with both empty and populated data.
- Keep the desktop sidebar, prominent pink **+ Add** button, large balance typography, and centered **New entry** dialog. Reuse the existing routes and actions.
