---
change_id: search-results
produced-by: lz-review
verdict: merge
created: 2026-12-09
updated: 2026-12-09
reviewed: main..HEAD (branch search-results), 3 phases and 1 code review round
delegated-to: /code-review, one pass; its fixes have had no further pass — author's session instruction (2026-12-09) not to stop
---

# Review: Search results and facets as screen 04

## Verdict

**merge** — phases done with output and red runs; no finding above nit open. Same session as the build.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification
completeness**. It does **not** cover general code correctness — logic errors, edge cases,
efficiency, idiom.

General correctness was reviewed separately by `/code-review` (one pass, 7 findings: 3 fixed, 4 accepted). The
fixes have not been through a review pass.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 3/5 | Plan written after the move; roadmap's "fix the design first" not done (recorded as D2). |
| Convention compliance | 5/5 | No core / server / shared change; search moved out of `app.tsx` (2,937 → 2,473). |
| Lessons compliance | 5/5 | Red runs with the mutation counted (rule 9), or shown applied where the count's pattern failed; no credential head shown. |
| Verification completeness | 5/5 | 3 of 3 phases with output; unit 566, integration 449, e2e 182. |

## Findings

### F1 — The design's column overlap was not fixed first

- **Severity:** minor
- **Category:** drift (roadmap)
- **Disposition:** accept
- **Because:** the overlap is in the drawing; the app's table sizes its own columns. The author may still want the
  design file corrected.

### F2 — Review fixes unreviewed

- **Severity:** minor
- **Category:** lesson
- **Disposition:** accept

## For the archive record

- `authNamesOf` is the one place auth values become labels in search.
- The sidebar shows no match count; the results header does.
