---
change_id: templates-tree
title: Templates tree and import dialog as screen 05 — filter, chevrons, source and folder icons
produced-by: lz-archive
archived: 2026-12-09
change-opened: 2026-12-09
ticket: null
verdict: merge (lz-review); one /code-review pass, its fixes unreviewed
outcome: shipped
milestone: M3, slice 9 (roadmap.md)
branch: templates-tree
raw: raw/
---

## 1. What was built

`TemplatesTree`, `ImportDialog` and `wsdlGroups` moved to `src/renderer/templates/templates-view.tsx` (`app.tsx`
2,473 → 2,069). The tree gained a filter (path, name, directory, source; counts follow the rows shown; a no-match
line), chevrons that turn, a source icon by kind, folder icons and an Import button with an icon. The dialog already
followed screen 05; its footer got the refresh icon.

**Differs from the plan:** the plan was written after the move. Review added: sections reopen under a filter (keyed
remount), an import clears the filter, the wider match, and counts that follow the rows.

## 2. Why this approach

`<details>` sections kept their native folding; only the marker and icons changed. Remounting the sections when a
filter is set or cleared opens them without turning folding into React state.

## 3. What was rejected

- **The Folder button, target directory picker and base-address option** (screen 05): need `src/core/` (D1).
- **Controlled `open` state for each section:** a keyed remount does the one thing needed.
- **Total counts under a filter** (as the Saved sidebar keeps): no action here depends on the total; counts follow
  the rows.

## 4. Surprises

- A red run with `-g` alone failed for the wrong reason: the scenario relies on the templates the file's first
  scenario generates.

## 5. What still stands

- Section keys include whether a filter is set; changing that brings back folded sections hiding matches.
- Review fixes unreviewed. Screen 05 alignment awaits the author: `raw/shot-templates.png`,
  `raw/design-05-templates.png`.
