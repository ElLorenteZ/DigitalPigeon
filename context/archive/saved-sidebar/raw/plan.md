---
change_id: saved-sidebar
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
inputs: [change.md, design screens 06 and 11 (Pencil, read 2026-12-09), code read 2026-12-09]
---

# Plan: Saved sidebar as screens 06 and 11

Written during the build, after the component had been moved and restyled; recorded as drift.

## Approach

`SavedRequestList` moves to `src/renderer/saved/saved-list.tsx` and takes screen 06's layout in the same step: its
state logic (create, rename and delete guards, the in-place confirmation) is kept as it was, only the markup changes.
The specs found rows by their visible text "<name> — <method> <URL>"; the open button keeps that text as its
accessible name, and the specs are ported to find rows by it.

Agent decisions (author's session instruction, following the design):
- D1 — The filter field "Filter saved requests…" is built: it narrows the list by name or address, in the renderer.
  Screen 06 draws it; it changes nothing stored. Its ⌘K hint is left out (⌘K belongs to History's search).
- D2 — Folder sections fold under their chevron; folding is not kept across reloads.
- D3 — The title row's sliders icon is left out: screen 06 gives it no action.
- D4 — A saved row's delete is an icon shown on hover, named "Delete" as before (not drawn on screen 06).

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Keep the row's visible text and add the design's look around it | The design splits name and path on two lines with a method badge. |
| Filter on the server | The list is already in the renderer; nothing to fetch. |
| Keep the fold state in a preference | Not asked for; folders are few. |

## Phases

| # | Goal | Executor | Verified by |
|---|---|---|---|
| 1 | `SavedRequestList` moved and restyled; specs ported | lz-e2e | Saved specs; new `e2e/saved-sidebar.spec.ts` (empty state, filter, fold, confirmation) with red runs |
| 2 | Screen 06 beside the app; gates | lz-build | screenshot + design export; unit, integration, e2e; byte search |

## Out of scope

Storage of saved requests and folders; the save bar.
