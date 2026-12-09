---
change_id: response-panel
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-09
updated: 2026-12-09
reviewed: aa9354d..98aa760 (branch response-panel-phase1, PR #23, draft); phase 1 of 7
delegated-to: /code-review, two passes; the second ran after the 1xx fix; the fixes after it changed comments and progress.md only
---

# Review: Restyle the workspace response panel — status header, chips, Request as sent tab, Split by auth

## Verdict

**merge-with-fixes** — phase 1 matches the plan, its two drifts are recorded, and its verification is complete. F1
(the branch duplicates work already on `main`) is accepted on the condition that PR #23 stays a draft and is not merged.

Phases 2–7 are not started. This review covers phase 1 only. `lz-change close` cannot pass on this folder until
the remaining phases are done or dropped.

This review ran in the same session that applied the phase 1 patch, made the two code-review fixes and wrote the
`progress.md` entries after them. The phase 1 code itself was written elsewhere (`response-panel phase1.patch`).

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification
completeness**. It does **not** cover general code correctness — logic errors, edge cases,
efficiency, idiom.

General correctness was reviewed separately by `/code-review` (two passes).

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | Every phase 1 path changed as planned; no spec file in the diff; nothing under `response/` imports `app.tsx`. Two drifts, both recorded (helpers in `call-text.ts`; 1xx colour and comments after code review). |
| Convention compliance | 3/5 | `AGENTS.md`: bodies still rendered as text only, no CSP change, no `src/core` / `src/server` / `src/shared` change. Against that: the branch reopens `context/changes/response-panel/`, which `main` has archived (F1). |
| Lessons compliance | 5/5 | Red run recorded for the one new mechanism (`statusClass` 1xx, `Expected: "info"`, `Received: "ok"`). Code review was re-run after the behaviour-changing fix. The byte search prints nothing. No test-strategy row names status colours. |
| Verification completeness | 5/5 | Phase 1 is marked done and carries typecheck, lint, unit 554, integration 449 and e2e 168, all run after the last code change. The earlier PARTIAL block is kept and closed explicitly. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| `statusClass`, `statusLabel`, `STATUS_TEXT` in `response/completion-view.tsx` | In `call-text.ts` | yes | decision — avoids a `call-text → completion-view → body-text → call-text` cycle |
| Phase 1 is move-only, with no behaviour change | 1xx statuses drawn `info`, not `ok`; new `src/renderer/call-text.test.ts`; two comments corrected | yes | decision — author request after `/code-review` |
| `change.md` Notes: "Branch: `response-panel`" | Branch `response-panel-phase1` (that name was taken by the merged branch) | **NO** | unrecorded — F2 |
| Plan paths under `e2e/` (`bodies.spec.ts`, `responses.spec.ts`, `support.ts`) | Not changed | n/a | phases 4–5, not started |
| `src/core/`, `src/server/`, `src/shared/` | Not changed | n/a | named as not to be changed; holds |

## Findings

### F1 — The branch repeats a change `main` already merged and archived

- **Severity:** major
- **Where:** `context/changes/response-panel/`; `src/renderer/app.tsx`, `src/renderer/response/{completion-view,parts-list,responses-strip,result-view}.tsx`
- **Category:** convention
- **Finding:** `main` holds the whole of `response-panel` (PR #22, `370a220`), and the id is archived at
  `context/archive/response-panel/`. This branch starts at `aa9354d`. Merging it would recreate
  `context/changes/response-panel/` beside the archive record, and five files conflict (`git merge-tree` against
  `origin/main`). An archived id must resolve to one change.
- **Disposition:** accept
- **Because:** author decision (2026-12-09): PR #23 is a review-only draft and is not merged. If the 1xx colour fix is
  wanted on `main`, it goes there as a separate change off `main`.

### F2 — `change.md` names a branch that does not hold this work

- **Severity:** nit
- **Where:** `context/changes/response-panel/change.md` Notes
- **Category:** drift
- **Finding:** Notes say "Branch: `response-panel`". The work is on `response-panel-phase1`, PR #23.
- **Disposition:** accept
- **Because:** the PR is not merged (F1), so the folder is not read as the record of this branch. The PR description
  names the branch.

## Lessons candidates

None. F1 comes from replaying an already-merged change, not from a recurring mistake.

## For the archive record

- Phase 1 was replayed from a patch onto `aa9354d` after the full change had merged. Its gates, integration and e2e,
  passed only on a machine with MongoDB; the original environment could not reach the Docker registry.
- The one behaviour change in phase 1 (1xx → `info`) exists only on `response-panel-phase1`. `main` still draws
  1xx as `ok`.
