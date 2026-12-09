---
change_id: search-results
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
inputs: [change.md, design screen 04 (Pencil, read 2026-12-09), screenshot of the app before the change]
---

# Plan: Search results and facets as screen 04

Written after a before-screenshot showed the structure already matched screen 04 (M1 slice 9); the gaps are listed
below. Recorded as written after Phase 1 ran.

## Approach

Move `SearchFilters`, `SearchResults` and their helpers to `src/renderer/search/search-view.tsx`, then close the gaps:
auth values masked through `authKey` everywhere they are shown (facet options numbered when two mask alike, chips,
summary, table cell; no raw value in a `title`); Sent as "Today 14:32:07"; row actions shown on hover, focus or
selection; a "Search history · N calls" title row; the footnote's info icon; checkboxes in the accent colour.

Agent decisions: D1 — the auth sub-label is dropped (no stored source). D2 — the design's column overlap is not
fixed in the design file (the app lays out its own table).

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Derive a sub-label from environment and scheme | Would read like a stored description; roadmap left it open; the masked label is enough to tell values apart. |
| Keep "Authorization: Bearer eyJ…a91f" | Shows the head of a credential (response-panel code review). |

## Phases

| # | Goal | Executor | Verified by |
|---|---|---|---|
| 1 | Search components in `src/renderer/search/` | lz-build | typecheck, lint, unit, full e2e, no spec in the diff |
| 2 | Screen 04's gaps closed | lz-e2e | `search.spec.ts` (Cookie scenario ported, masked and Sent asserted) with red runs |
| 3 | Screen 04 beside the app; gates | lz-build | screenshots + exports; unit, integration, e2e |
