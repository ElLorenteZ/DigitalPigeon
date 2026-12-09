---
change_id: templates-tree
produced-by: lz-review
verdict: merge
created: 2026-12-09
updated: 2026-12-09
reviewed: main..HEAD (branch templates-tree), 3 phases and 1 code review round
delegated-to: /code-review, one pass; its fixes have had no further pass — author's session instruction (2026-12-09) not to stop
---

# Review: Templates tree and import dialog as screen 05

## Verdict

**merge** — phases done with output and red runs; no finding above nit open. Same session as the build.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification
completeness**. It does **not** cover general code correctness — logic errors, edge cases,
efficiency, idiom.

General correctness was reviewed separately by `/code-review` (one pass, 6 findings, all fixed). The fixes have not
been through a review pass.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 3/5 | Plan written after the move; Folder button, target directory and base-address option not built (D1, recorded). |
| Convention compliance | 5/5 | No core / server / shared change; templates moved out of `app.tsx` (2,473 → 2,069). |
| Lessons compliance | 4/5 | Red runs counted (rule 9); one red run redone over the whole file; one fix without a scenario. |
| Verification completeness | 5/5 | 3 of 3 phases with output; unit 566, integration 449, e2e 183. |

## Findings

### F1 — Screen 05 features not built

- **Severity:** minor
- **Category:** drift (roadmap decision)
- **Disposition:** accept
- **Because:** the Folder button, target directory and base-address option need `src/core/` (templates are filed
  by source); outside M3's boundary. Left to the author.

### F2 — Review fixes unreviewed; item 2 has no scenario

- **Severity:** minor
- **Category:** lesson
- **Disposition:** accept
