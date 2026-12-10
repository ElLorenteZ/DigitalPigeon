---
change_id: system-states
title: System states sweep — screens 03 and 11 as state notices; network errors show their record
status: closed
ticket: null
created: 2026-12-09
updated: 2026-12-09
closed: 2026-12-10
produced-by: lz-change
---

## Intent

"Continue with implementation of roadmap. For this session don't ask me for permissions. Beginning with current PR,
merge directly to master until the roadmap is completed" (author, 2026-12-09). M3 slice 10:

> System states sweep — Each remaining card of screens 03 and 11 (database down or not configured, server
> unreachable, in flight, not recorded, empty results, delete with undo) matches its app state; status bar and toasts
> match

Carried into this slice (`roadmap.md`): a network-error response (ERR) gets its Recorded chip and Request as sent.

## Boundary

**This change covers:** a shared state notice (icon, lead, explanation) and its use for database down / not
configured, server unreachable, a request in flight, a response not recorded, a spec that could not be read, an empty
search result and a refused folder name; the curl "copied" line and the paged-body line in screen 03's words; the ERR
response's Recorded chip and Request as sent.

**Explicitly not in this change:** the status bar's own line (kept: specs and the design agree on its content);
what any state means in `src/core/` or `src/server/`.

## Notes

- Author instruction for this session (2026-12-09): no questions; decisions follow the design.
- Branch: `system-states`.
- Outcome (2026-12-10): shipped — PR #30; owed full e2e and red runs done on `main` afterwards.
