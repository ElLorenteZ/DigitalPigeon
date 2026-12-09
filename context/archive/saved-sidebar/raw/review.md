---
change_id: saved-sidebar
produced-by: lz-review
verdict: merge
created: 2026-12-09
updated: 2026-12-09
reviewed: main..HEAD (branch saved-sidebar), 2 phases and 1 code review round
delegated-to: /code-review, one pass; its fixes have had no further pass — author's session instruction (2026-12-09) not to stop
---

# Review: Saved sidebar as screens 06 and 11

## Verdict

**merge** — phases done with output and red runs; no finding above nit open. Same session as the build.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification
completeness**. It does **not** cover general code correctness — logic errors, edge cases,
efficiency, idiom.

General correctness was reviewed separately by `/code-review` (one pass, 8 findings: 5 fixed, 3 accepted). The
fixes have not been through a review pass.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 3/5 | Plan written during the build; move and restyle in one phase (recorded). No plan review. |
| Convention compliance | 5/5 | Text only, no CSP change, no core / server / shared change; `SavedRequestList` out of `app.tsx` (3,140 → 2,937). |
| Lessons compliance | 4/5 | Red runs for every mechanism (one redone after a replacement did not apply); no re-review after pass 1. |
| Verification completeness | 5/5 | 2 of 2 phases with output; unit 566, integration 449, e2e 181. |

## Findings

### F1 — Plan after the build, no plan review

- **Severity:** minor
- **Category:** drift
- **Disposition:** accept
- **Because:** the change keeps the component's logic and changes markup; D1–D4 record the design-led decisions.

### F2 — Review fixes unreviewed

- **Severity:** minor
- **Category:** lesson
- **Disposition:** accept
- **Because:** both important fixes have red-checked scenarios; listed in `progress.md`.

## Lessons candidates

- A red run "passed" twice in this session because a text replacement did not match code the formatter had
  reflowed (here, and `environment-pill`'s first attempt). Second distinct incident of one class: a mutation that
  did not apply reads as a passing red run. `lz-lessons` to judge.

## For the archive record

- Sections carry `items` (filtered) and `total` (all); counts and the confirmation use `total`.
- D1 filter built (name and path); D2 folding not kept; D3 no sliders icon; D4 hover row delete.
