---
change_id: templates-tree
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
inputs: [change.md, design screen 05 (Pencil, read 2026-12-09), code read 2026-12-09]
---

# Plan: Templates tree and import dialog as screen 05

Written after the move ran; recorded as drift.

## Approach

Move `TemplatesTree`, `ImportDialog` and `wsdlGroups` to `src/renderer/templates/templates-view.tsx`. The tree keeps
its `<details>` sections; their native marker is replaced by a chevron that turns, a source icon (braces for
OpenAPI, file-code for WSDL) and a folder icon per directory. A filter field narrows the tree to templates whose path
or name holds the text; sources and directories with no match are hidden while it is set, and counts stay what each
holds. The dialog already follows screen 05; its footer gets the refresh icon.

Agent decision D1: the "Folder" button, the "Target directory" picker and the base-address option are not built
(roadmap decision for slice 9; they need `src/core/`).

## Phases

| # | Goal | Executor | Verified by |
|---|---|---|---|
| 1 | Templates components in `src/renderer/templates/` | lz-build | typecheck, lint, unit, full e2e, no spec in the diff |
| 2 | Filter, chevrons, icons; footer icon | lz-e2e | `templates.spec.ts` + new filter scenario with a red run |
| 3 | Screen 05 beside the app; gates | lz-build | screenshot + export; unit, integration, e2e |
