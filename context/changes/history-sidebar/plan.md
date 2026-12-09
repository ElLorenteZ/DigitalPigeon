---
change_id: history-sidebar
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
inputs: [change.md, design screens 01 and 09 (Pencil, read 2026-12-09), code read 2026-12-09]
---

# Plan: History sidebar as screens 01 and 09

Written after Phase 1 (the move) had run; recorded as drift in `progress.md`.

## Approach

Move first: `HistoryList`, `HistoryRow`, `MethodBadge`, the group-name helpers, `outcome` and `StatusFilter` go from
`app.tsx` to `src/renderer/history/`. Then restyle in place, keeping every accessible name the specs use except the
split group names, which take `authKey` (carried from `response-panel` code review).

Agent decisions (author's session instruction, following the design):
- D1 — Screen 09 over screen 01 for the controls under the search field: the status filter and the view row.
  Screen 01's Method / Environment / Auth header dropdowns are not built; the search's own facets stay behind the
  Filters button, which moves to the title row as screen 09's sliders icon (roadmap decision for slice 7).
- D2 — ⌘K (Ctrl+K) focuses History's search from any sidebar tab, as screens 01 and 04 hint.
- D3 — Split by auth stays in the view row (shipped behaviour, not drawn), drawn as the strip's switch.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Build screen 01's facet dropdowns | New filtering in the sidebar; screen 09, drawn later, shows the status filter there instead. |
| Remove Split by auth from History | Shipped behaviour with specs; the design omits it rather than removes it. |
| Expanded calls as full rows | Screen 09 draws compact lines (dot, code, time, auth, duration). |

## Phases

| # | Goal | Executor | Verified by |
|---|---|---|---|
| 1 | History components in `src/renderer/history/` | lz-build | typecheck, lint, unit, full e2e, no spec in the diff |
| 2 | Title row, search (icon, ⌘K), status filter, view row, group and compact rows | lz-e2e | History specs; new scenarios: ⌘K from another tab; split group names and compact rows by `authKey`; red runs |
| 3 | Screen 09 beside the app; gates | lz-build | screenshot + design export; unit, integration, e2e; byte search |

## Out of scope

Saved sidebar (`saved-sidebar`); search results and facets (slice 8); what History lists.
