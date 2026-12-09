---
change_id: environment-pill
produced-by: lz-review
verdict: merge
created: 2026-12-09
updated: 2026-12-09
reviewed: main..HEAD (branch environment-pill), 4 phases and 2 code review rounds
delegated-to: /code-review, two passes; pass 2's fixes have had no further pass — author's session instruction (2026-12-09) not to stop
---

# Review: Environment pill and menu, and the environments dialog

## Verdict

**merge** — every phase done with output and red runs; drifts recorded; no finding above nit open.

This review ran in the same session that planned and built the change.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification
completeness**. It does **not** cover general code correctness — logic errors, edge cases,
efficiency, idiom.

General correctness was reviewed separately by `/code-review` (two passes, 13 findings; dispositions in
`progress.md`). Pass 2's fixes have not been through a review pass.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | Phases 1–4 as planned; Phases 2 and 3 verified together (recorded); review fixes beyond the plan recorded. |
| Convention compliance | 5/5 | `AGENTS.md`: text only, no CSP change, no core / server / shared change; editor moved out of `app.tsx` (3,643 → 3,559 lines). |
| Lessons compliance | 4/5 | A red run per mechanism (8 recorded); byte search clean; History not read. Code review not re-run after pass 2 (fixes listed). No test-strategy row names the select or editor. |
| Verification completeness | 5/5 | 4 of 4 phases done with output; final unit 566, integration 449, e2e 179. One intermittent e2e failure recorded with its reruns. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Phases 2 and 3 verified separately | Together | yes | decision |
| — | Pre-existing `setActiveEnvironment` stub leak in `environments.spec.ts` fixed | yes | decision |
| Dialog shows the shared environments error | Its own change error; title-bar alert hidden while open | yes (review 1.1, 2.2) | decision |
| Pill named "Environment: <name>" | "Environment: <name> — <base>" | yes (review 2.6) | decision |

## Findings

### F1 — Pass 2's fixes have no review pass

- **Severity:** minor
- **Where:** `environment-menu.tsx`, `environments-dialog.tsx`, `app.tsx`
- **Category:** lesson ("Run code review once more …")
- **Finding:** listed here and in `progress.md`; the stop follows the author's session instruction.
- **Disposition:** accept
- **Because:** the two important fixes have scenarios shown red; the rest are guards and labels.

### F2 — Escape or Close drops unsaved edits

- **Severity:** nit
- **Where:** `environments-dialog.tsx`
- **Category:** drift
- **Finding:** raised by both review passes.
- **Disposition:** accept
- **Because:** the footer names the unsaved edits; screen 08 draws no confirmation. Author may overrule.

## Lessons candidates

- A stub that answers without calling the real operation, left in place, silently changed later scenarios in the
  same file (`environments.spec.ts`). Related to the `call-record` observation (a stub answering with its own ids):
  both are stubs that diverge from the real operation. `lz-lessons` to judge.

## For the archive record

- The menu is a listbox; the dialog is modal with its own error state. `e2e/support.ts` holds the helpers every spec
  uses to choose an environment; the old option labels are kept as accessible names.
- Dot colours are a hash of the name (D1).
