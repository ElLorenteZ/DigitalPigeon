---
change_id: response-panel
title: Restyle the workspace response panel as screens 01 and 09, and move it out of app.tsx
status: closed
ticket: null
created: 2026-12-08
updated: 2026-12-09
closed: 2026-12-09
produced-by: lz-change
---

## Intent

Opened after `request-editors` (M3 slice 3) was merged with "I've merged pr with request-editors continue with next
element from the roadmap". The intent is M3 slice 4 of `context/foundation/roadmap.md`:

> Response panel — Response header, chips with ×, Body / Headers / Request as sent tabs, Split by auth switch and the
> "not in X" environment notice look like screens 01 and 09

Screens: 01, 09, 11.

## Boundary

**This change covers:**
- The response header in the workspace: status pill, timer and size icons, Recorded chip with the record id
  (screen 01).
- The responses strip chips with × (screen 01), and the Split by auth switch with the auth key (screen 09).
- Body / Headers / Request as sent tabs in the workspace response (screen 01); "Request as sent" shows data the app
  already records.
- The "not in X" environment notice (screen 09) and the response-area states screen 11 draws, if any.
- The response components this slice changes, moved out of `src/renderer/app.tsx` into files under `src/renderer/`
  (M3 exit criterion 6).
- e2e specs that locate the response panel's controls, ported inside this change.

**Explicitly not in this change:**
- The call record page (screen 02) — M3 slice 5, even where it reuses pieces restyled here; only shared pieces move.
- The request header, save bar and editors — done in slices 2 and 3.
- The environment pill, menu and dialog — slice 6; the History and Saved sidebars — slice 7.
- System-state cards not owned by the response area (database down, server unreachable, toasts) — slice 10.
- Any change in `src/core/` or `src/server/`: what is sent, recorded and returned does not change. A need there
  re-cuts the slice.
- New behaviour the design draws that the app does not have: listed as a decision for the author, not built until
  decided (M3 rule).

## Notes

- Prior art: `context/archive/request-editors/record.md`, `context/archive/request-header-bar/record.md`,
  `context/archive/responses-strip/record.md`, `context/archive/history-grouping/` (Split by auth).
- Design file: `~/Documents/digital-pigeon.pen`, screens 01, 09 and the response-area cards of 11. Read through the
  Pencil MCP only.
- Calibration from the roadmap: about one day and one code-review pass per slice; keep accessible names stable where
  the design allows.
- Outcome (2026-12-09): built in 6 verified phases (4 recorded decisions); lz-review verdict merge-with-fixes, its F1
  fixed; three `/code-review` passes, their fixes applied and the rest dispositioned in `review.md` (two items carried
  to slices 5, 7 and 10 in `roadmap.md`). PR #22 open against `main`.
