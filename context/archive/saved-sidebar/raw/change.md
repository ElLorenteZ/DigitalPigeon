---
change_id: saved-sidebar
title: Saved sidebar as screens 06 and 11 — filter, folder sections, in-place confirmation, empty state
status: closed
ticket: null
created: 2026-12-09
updated: 2026-12-09
closed: 2026-12-09
produced-by: lz-change
---

## Intent

"Continue with implementation of roadmap. For this session don't ask me for permissions. Beginning with current PR,
merge directly to master until the roadmap is completed" (author, 2026-12-09). M3 slice 7, part 2 (part 1 was
`history-sidebar`):

> Saved: folder sections, in-place confirmation, New folder, empty state as screens 06 and 11

## Boundary

**This change covers:**
- The Saved title row, the filter field, the New folder field, folder sections (chevron, icon, name, count, hover
  rename and delete), saved rows (method, name, path), the in-place delete confirmation and the empty state.
- `SavedRequestList` moved out of `src/renderer/app.tsx`.
- e2e specs that locate the Saved rows, ported.

**Explicitly not in this change:**
- How saved requests and folders are stored, renamed or deleted (`src/core/`, `src/server/`, `src/shared/`).
- The save bar (slice 2, done).

## Notes

- Author instruction for this session (2026-12-09): no questions; decisions follow the design, recorded as agent
  decisions.
- Branch: `saved-sidebar`.
- Outcome (2026-12-09): shipped — 2 phases, 1 code review pass, lz-review merge.
