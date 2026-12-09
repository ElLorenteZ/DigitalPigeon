---
change_id: search-results
title: Search results and facets as screen 04 — masked auth labels, relative Sent, hover actions
status: closed
ticket: null
created: 2026-12-09
updated: 2026-12-09
closed: 2026-12-09
produced-by: lz-change
---

## Intent

"Continue with implementation of roadmap. For this session don't ask me for permissions. Beginning with current PR,
merge directly to master until the roadmap is completed" (author, 2026-12-09). M3 slice 8:

> Search results table — Screen 04: facets, chips, table with hover actions, masked auth labels

## Boundary

**This change covers:** the search sidebar's title row, auth labels masked in facets, chips, the table and the
summary; the Sent column as day and time; row actions on hover; the footnote; `SearchFilters` and `SearchResults`
moved out of `src/renderer/app.tsx`.

**Explicitly not in this change:** what search finds or filters (`src/core/`, `src/server/`, `src/shared/`); the
design's auth sub-label ("staging · service token"), which has no stored source (roadmap decision for slice 8).

## Notes

- Author instruction for this session (2026-12-09): no questions; decisions follow the design.
- Roadmap: "Before slice 8: screen 04's URL column overlaps the Environment column in the design; fix the design
  first." Not done: the app's table lays its columns out itself, so the overlap in the drawing does not carry over;
  the design file is left as it is (agent decision).
- Branch: `search-results`.
- Outcome (2026-12-09): shipped — 3 phases, 1 code review pass, lz-review merge.
