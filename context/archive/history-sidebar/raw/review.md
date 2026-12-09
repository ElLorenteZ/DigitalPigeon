---
change_id: history-sidebar
produced-by: lz-review
verdict: merge
created: 2026-12-09
updated: 2026-12-09
reviewed: main..HEAD (branch history-sidebar), 3 phases and 1 code review round
delegated-to: /code-review, one pass; its fixes have had no further pass — author's session instruction (2026-12-09) not to stop
---

# Review: History sidebar as screens 01 and 09

## Verdict

**merge** — phases done with output and red runs; drifts recorded; no finding above nit open. Same session as the
build.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification
completeness**. It does **not** cover general code correctness — logic errors, edge cases,
efficiency, idiom.

General correctness was reviewed separately by `/code-review` (one pass, 6 findings, all fixed). The fixes have not
been through a review pass.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 3/5 | Phases as planned, but `plan.md` was written after Phase 1 ran (recorded) and no plan review ran. |
| Convention compliance | 5/5 | Text only, no CSP change, no core / server / shared change; History moved out of `app.tsx` (3,559 → 3,140). |
| Lessons compliance | 4/5 | Red runs for every mechanism (one redone after reading focus too early); shared-class CSS added by selector, not by changing `.strip-toggle` (response-panel F1 lesson). No re-review after pass 1. |
| Verification completeness | 5/5 | 3 of 3 phases with output; unit 566, integration 449, e2e 180. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Plan before code | Plan written after the move | yes | decision |
| — | Review fixes: ⌘K guards, numbered duplicate names, URL title, platform hint | yes | decision |

## Findings

### F1 — No plan review, and the plan followed the first phase

- **Severity:** minor
- **Where:** `plan.md`
- **Category:** drift
- **Finding:** the move ran before the plan existed; no `lz-plan-review` ran on this change.
- **Disposition:** accept
- **Because:** the move is the fixed first step of every M3 slice, verified by an unchanged full suite; the restyle
  decisions (D1–D3) are recorded with the design as their basis.

### F2 — Review fixes unreviewed

- **Severity:** minor
- **Where:** `app.tsx` ⌘K handler, `history-list.tsx`
- **Category:** lesson
- **Disposition:** accept
- **Because:** both important fixes have scenarios shown red; listed in `progress.md`.

## Lessons candidates

- A focus assertion read before a next-frame focus passed in a red run (the shortcut focuses after
  `requestAnimationFrame`). Instance; the standing red-run rule caught it.

## For the archive record

- D1: screen 09's status filter over screen 01's facet dropdowns; Filters is the title row's sliders icon.
- Split group names go through `splitAuthNames` (authKey + numbering).
