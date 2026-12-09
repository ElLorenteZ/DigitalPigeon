---
change_id: saved-sidebar
title: Saved sidebar as screens 06 and 11 — filter, folder sections, in-place confirmation, empty state
produced-by: lz-archive
archived: 2026-12-09
change-opened: 2026-12-09
ticket: null
verdict: merge (lz-review); one /code-review pass, its fixes unreviewed
outcome: shipped
milestone: M3, slice 7 part 2 (roadmap.md)
branch: saved-sidebar
raw: raw/
---

## 1. What was built

`SavedRequestList` moved to `src/renderer/saved/saved-list.tsx` and took screen 06's look in the same step: title
"Saved · N in M folders", a filter field (name or path), the New folder field with "+ Folder", folder sections that
fold (chevron, icon, name, count, hover rename and delete), rows with method badge, name and path, the in-place
confirmation with "Their calls stay in History. This cannot be undone.", an empty state and a no-match line.

**Differs from the plan:** the plan was written during the build; move and restyle were one phase. Code review made
counts and the confirmation use the folder's full count while a filter is typed, and the filter match only what a row
shows.

## 2. Why this approach

The component's logic (create, rename and delete guards, the confirmation) was kept as it was and only its markup
changed. The open button keeps "<name> — <method> <URL>" as its accessible name, so specs moved from visible text to
that name.

## 3. What was rejected

- **Keeping the row's one-line text.** Screen 06 splits name and path with a method badge.
- **A server-side filter.** The list is already in the renderer.
- **Remembering folded sections.** Not asked for; folders are few.
- **The title row's sliders icon.** Screen 06 gives it no action.
- **Unfolding a folder after a save into it; confirming a row delete.** Raised by review; accepted.

## 4. Surprises

- A filtered list made the delete confirmation under-count what the delete removes (review): counts of what is shown
  and of what an action affects are different numbers.
- A red run passed because its text replacement missed code the formatter had reflowed; promoted to a standing rule
  with the `call-record` incident.

## 5. What still stands

- Sections carry `items` (filtered) and `total` (all); counts and the confirmation use `total`.
- Review fixes unreviewed. Screen 06 alignment awaits the author: `raw/shot-saved.png`, `raw/design-06-saved.png`.
