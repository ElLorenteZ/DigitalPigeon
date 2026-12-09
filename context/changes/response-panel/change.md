---
change_id: response-panel
title: Restyle the workspace response panel — status header, chips, Request as sent tab, Split by auth
status: planned
ticket: null
created: 2026-12-09
updated: 2026-12-09
closed: null
produced-by: lz-change
---

## Intent

Opened with "continue with next element from the roadmap", right after `request-editors` (M3 slice 3) merged as
PR #21. The intent is M3 slice 4 of `context/foundation/roadmap.md`:

> Response panel — Response header, chips with ×, Body / Headers / Request as sent tabs, Split by auth switch and the
> "not in X" environment notice look like screens 01 and 09 (Screens 01, 09, 11)

## Boundary

**This change covers:**
- The workspace response header: status pill, timer and size, the Recorded chip with the record id (screen 01).
- The chips above the response, each with × (screens 01 and 09).
- Tabs Body / Headers / Request as sent in the workspace response (screen 01).
- The Split by auth switch with the auth key (screens 01 and 09).
- The "not in X" environment notice (screen 09) and the response-panel states drawn in screen 11.
- The components this changes moved out of `src/renderer/app.tsx` into files under `src/renderer/` (M3 exit
  criterion 6).
- e2e specs that locate the response panel's controls, ported inside this change.

**Explicitly not in this change:**
- The call record page (action row, chip row, other responses, stacked response column, breadcrumb) — M3 slice 5,
  even where it reuses pieces restyled here.
- The environment pill, menu and dialog in the title bar — M3 slice 6.
- History and Saved sidebars, including group rows and status combo — M3 slice 7.
- The "Not sent yet" state of an edited copy — shipped in slice 2 (`request-header-bar`).
- Any change in `src/core/` or `src/server/`: what is sent, recorded and returned does not change. A need there
  re-cuts the slice.
- Behaviour the design draws that the app does not have: listed as a decision for the author in the plan, not built.

## Notes

- Prior art: `context/archive/request-editors/record.md` (slice 3) and `context/archive/request-header-bar/record.md`
  (slice 2).
- `roadmap.md` still lists slice 3 as "built 2026-12-08, in review"; PR #21 is merged (`aa9354d`). The roadmap is
  `lz-roadmap`'s file and is not edited by this change.
- Branch: `response-panel`.
