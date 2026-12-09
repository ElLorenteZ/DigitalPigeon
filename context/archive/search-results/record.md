---
change_id: search-results
title: Search results and facets as screen 04 — masked auth labels, relative Sent, hover actions
produced-by: lz-archive
archived: 2026-12-09
change-opened: 2026-12-09
ticket: null
verdict: merge (lz-review); one /code-review pass, its fixes unreviewed
outcome: shipped
milestone: M3, slice 8 (roadmap.md)
branch: search-results
raw: raw/
---

## 1. What was built

`SearchFilters` and `SearchResults` moved to `src/renderer/search/search-view.tsx` (`app.tsx` 2,937 → 2,473). A
before-screenshot showed the layout already matched screen 04, so the change closed the gaps: auth values masked
through `authKey` in the facet, chips, summary and table, numbered when two read the same (`authNamesOf`); Sent as
"Today 14:32:07"; row actions shown on hover, focus or selection; a "Search history" title row; the footnote icon;
accent checkboxes.

**Differs from the plan:** the plan was written after the move. The sidebar's match count was added and then removed
in review (it disagreed with the results header under a Method filter or a held delete).

## 2. Why this approach

Masking in one helper keeps every place that shows an auth value consistent, including the numbering that tells
alike-masked values apart.

## 3. What was rejected

- **A derived auth sub-label** ("staging · service token"): no stored source; dropped (D1).
- **Fixing the design file's column overlap first:** the app lays out its own table (D2).
- **The method-facet sum as the sidebar count:** wrong under a Method filter and after a held delete.
- **`pointer-events: none` on hidden row actions:** blocked the clicks the specs make; reverted.

## 4. Surprises

- The facet counts exclude their own filter, so their sum is not the match count.
- A grep pattern holding `$` counted 0 for an applied mutation; the received text showed it applied.

## 5. What still stands

- `authNamesOf` (search) and `splitAuthNames` (History) number alike-masked values the same way; keep them in step.
- The auth facet is keyed by value only (pre-existing, `src/core/call-store.ts`).
- Review fixes unreviewed. Screen 04 alignment awaits the author: `raw/shot-search.png`, `raw/design-04-*.png`.
