---
change_id: environment-pill
title: Environment pill and menu in the title bar, and the environments dialog (screens 01, 08, 09, 11)
status: closed
ticket: null
created: 2026-12-09
updated: 2026-12-09
closed: 2026-12-09
produced-by: lz-change
---

## Intent

"Continue with implementation of roadmap. For this session don't ask me for permissions. Beginning with current PR,
merge directly to master until the roadmap is completed" (author, 2026-12-09). Next roadmap item, M3 slice 6:

> Environment pill, menu and dialog — The title-bar pill opens the environment menu; "Manage environments…" opens the
> dialog of screen 08; the detected-environment state shows (Screens 01, 08, 09, 11)

## Boundary

**This change covers:**
- The title-bar pill (dot, name, base address, chevrons) replacing the native select and the "Environments" button.
- The environment menu of screen 09: All environments, each environment with its base address and a check on the
  selected one, "Manage environments…", the hint line.
- The environments dialog of screen 08: rows with marker, name, base address, Save when edited, "selected", Delete;
  the new row with Add; the two notes; the footer with the unsaved summary and Close.
- The environment components moved out of `src/renderer/app.tsx` (M3 exit criterion 6).
- e2e specs that locate the select, the button or the panel, ported.

**Explicitly not in this change:**
- The detected-environment notice: already as screen 11 (slice 2, `request-header-bar`); only checked.
- How environments are stored, matched or applied to a send (`src/core/`, `src/server/`, `src/shared/`).
- History, Saved and search (slices 7, 8).

## Notes

- Author instruction for this session (2026-12-09): no questions; merge each slice to `main` once its gates pass;
  decisions follow the design and are recorded as agent decisions.
- Branch: `environment-pill`.
- Outcome (2026-12-09): shipped — 4 phases done, 2 code review passes, lz-review merge.
