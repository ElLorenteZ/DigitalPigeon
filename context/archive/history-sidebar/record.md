---
change_id: history-sidebar
title: History sidebar as screens 01 and 09 — header, search, status filter, view row, group rows
produced-by: lz-archive
archived: 2026-12-09
change-opened: 2026-12-09
ticket: null
verdict: merge (lz-review); one /code-review pass, its fixes unreviewed
outcome: shipped
milestone: M3, slice 7 part 1 (roadmap.md); part 2 is saved-sidebar
branch: history-sidebar
raw: raw/
---

## 1. What was built

The History components moved out of `app.tsx` into `src/renderer/history/` (`history-list.tsx`,
`status-filter.tsx`). The sidebar then took screen 09's look: title row with the count, the selected environment and
Filters as a sliders icon; a search field with icon and a platform ⌘K / Ctrl K hint, and the shortcut itself; the
status filter as one bordered field with icon and "Status"; the view row (By request / By day with icons, "N requests
· M calls", Split by auth as the strip's switch); group rows with a leading chevron, "newest …" and ×count; expanded
calls as compact lines (dot, code, time, auth, duration). Split group names and compact lines name auth through
`authKey`, numbered when two read the same.

**Differs from the plan:** the plan was written after the move had run. Code review added the ⌘K guards, the
numbering, the URL tooltip and the platform hint.

## 2. Why this approach

Move first, then restyle, as every M3 slice. Accessible names stayed, except the split group names, so the History
specs ported by a few patterns. The switch look is shared by adding a selector, not by restyling `.strip-toggle`
(slice 4's F1 lesson).

## 3. What was rejected

- **Screen 01's Method / Environment / Auth dropdowns.** Screen 09, drawn later, puts the status filter there;
  search keeps its facets behind Filters (D1).
- **Removing Split by auth from History.** Shipped behaviour; the design omits it.
- **Full rows for expanded calls.** Screen 09 draws compact lines.
- **`authKey` names without numbering.** Short credentials collided (review).

## 4. Surprises

- `authKey` hides credentials under 12 characters, so the spec's tokens had to be lengthened to show a tail, and two
  short tokens produced identical group names.
- A focus check read before a `requestAnimationFrame` focus passed in a red run; waiting two frames fixed it.

## 5. What still stands

- ⌘K handler in `App` (`IS_MAC`, modal / Monaco / defaultPrevented guards).
- The count reads "N calls", not screen 09's "6 of 41 calls": the unfiltered total is not fetched.
- Review fixes unreviewed. Screen 09 alignment awaits the author: `raw/shot-history.png`, `raw/design-09-history.png`.
