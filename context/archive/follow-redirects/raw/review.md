---
change_id: follow-redirects
produced-by: lz-review
verdict: merge
created: 2026-12-13
updated: 2026-12-13
reviewed: main (merge-base abc66a8) + working tree; 4 phases
delegated-to: /code-review, one pass 2026-12-13 (F1); no second pass on Phase 4 (recorded)
---

# Review: Follow HTTP redirects, with a per-request switch, recorded as one call with its hops

## Verdict

**merge** — the change follows its plan with recorded decisions; `/code-review` findings fixed or disputed; every
phase evidenced. Phase 4's fixes are pure rule changes in `nextHop`, each with a unit test shown red; no second
`/code-review` pass (standing rule 5 not met for them, recorded).

This review ran in the same session that planned and built the change.

## Scope of this review

Covers plan drift, conventions, lessons, verification completeness. General correctness was reviewed by
`/code-review` (F1).

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 5/5 | Every planned path changed; decisions recorded (hop shape, Edit in the renderer, name-pattern secrets). |
| Convention compliance | 5/5 | undici only in `src/core`; T1.3 holds for the first request and is extended to hops; tests on `dp_test_*`. |
| Lessons compliance | 4/5 | Rules 3, 9: every guard red (one filter mistake redone). Rule 4: T1.3, T2.7 rows. Rule 5: no pass after Phase 4. |
| Verification completeness | 5/5 | 4/4 phases with output; full e2e failures under load rerun alone and passed. |

## Findings

### F1 — /code-review findings

- **Severity:** major (3), minor (3)
- **Category:** verification
- **Finding:** a typed Host was replaced on a same-origin redirect; a GET body was dropped on 307/308; custom secret
  headers followed a cross-origin redirect; a hop's URL kept its fragment; a CSS variable that does not exist;
  `respondBy` could leak into later tests of a shared capture server.
- **Disposition:** fix now — the first five, done in Phase 4. Dispute — the last: `ipc.int.test.ts` and
  `redirect.int.test.ts` start a new capture server per test (`beforeEach`), so the responder cannot outlive its test.

### F2 — `Copy as curl` does not follow

- **Severity:** minor
- **Category:** drift
- **Finding:** the exported command has no `-L`; it does not follow redirects as the app does.
- **Disposition:** accept — out of scope by the plan; recorded as a known difference.

## Lessons candidates

- None.

## For the archive record

- One loop in `sendWireAndRecord` serves send and replay; the rule for each hop is a pure function (`nextHop`).
- The first request stays exactly what went on the wire; hops are recorded on the completion.
