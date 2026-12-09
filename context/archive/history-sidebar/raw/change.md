---
change_id: history-sidebar
title: History sidebar as screens 01 and 09 — header, search, status filter, view row, group rows
status: closed
ticket: null
created: 2026-12-09
updated: 2026-12-09
closed: 2026-12-09
produced-by: lz-change
---

## Intent

"Continue with implementation of roadmap. For this session don't ask me for permissions. Beginning with current PR,
merge directly to master until the roadmap is completed" (author, 2026-12-09). Next roadmap item, M3 slice 7:

> History and Saved sidebars — History: search, filters, status combo, By request / By day, group rows as screens 01
> and 09. Saved: folder sections, in-place confirmation, New folder, empty state as screens 06 and 11

Slice 7 is cut in two changes: this one (History), then `saved-sidebar` (Saved). They touch separate components and
specs and can ship apart.

## Boundary

**This change covers:**
- History's title row (count and selected environment, Filters as an icon button), the search field with its ⌘K hint,
  the status filter's look, the view row (By request / By day with icons, the summary, Split by auth).
- Group rows (chevron, method, path, "newest …", code, ×count) and the expanded group's calls; day rows.
- History group names and expanded calls naming auth through `authKey` (carried from `response-panel` code review).
- The History components moved out of `src/renderer/app.tsx`.
- e2e specs that locate these controls, ported.

**Explicitly not in this change:**
- The Saved sidebar — `saved-sidebar`, next.
- The search results table and search facets — slice 8.
- What History lists, how it is filtered, grouped or searched (`src/core/`, `src/server/`, `src/shared/`).

## Notes

- Author instruction for this session (2026-12-09): no questions; merge each slice to `main` once its gates pass;
  decisions follow the design and are recorded as agent decisions.
- Branch: `history-sidebar`.
- Outcome (2026-12-09): shipped — 3 phases, 1 code review pass, lz-review merge.
