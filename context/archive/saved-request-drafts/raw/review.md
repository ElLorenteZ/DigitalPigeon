---
change_id: saved-request-drafts
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-13
updated: 2026-12-13
reviewed: main (merge-base 9fb90f9) + working tree; 4 phases
delegated-to: /code-review, two passes 2026-12-13 (F1, F3); no third pass after Phase 5 (recorded in F3)
---

# Review: Keep unsaved edits of each saved request across switching and reloads

## Verdict

**merge-with-fixes** — the change matches its plan with every divergence recorded; `/code-review` found 10 issues,
fixed in Phase 4 except one recorded decision; standing rule 5 asks for one more pass on the fixes (F1).

This review ran in the same session that planned and built the change.

## Scope of this review

Covers plan drift, conventions, lessons, verification completeness. Does NOT cover general code correctness, which
`/code-review` reviewed (F1).

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | Every changed file is a planned path except `call-store.ts` (the sweep, recorded as a plan defect) and `e2e/multipart.spec.ts` (recorded). Decisions recorded: `getDraft` beside `get`, Discard through the effect, icon button, startup guard, 400 ms loss. |
| Convention compliance | 5/5 | AGENTS.md: storage in the server (drafts in MongoDB through named operations); tests on `dp_test_*`. |
| Lessons compliance | 5/5 | Rules 3 and 9: every guard shown red, mutation counted; invalid first reds redone and recorded. Rule 4: T2.10 row. New rule (stubs restored after settle): every new stub restores in a `finally` after release and `settle`. |
| Verification completeness | 5/5 | 4/4 phases with commands and output; full gates at normal load; the loaded run's failures rerun alone and recorded. |

## Findings

### F1 — /code-review findings

- **Severity:** major (9), nit (1)
- **Category:** verification
- **Finding:** Save could run twice while waiting for the draft chain; Save read the form identity after the wait;
  Discard or typing back raced an in-flight draft write; the startup reopen could replace typing or a click; edits in
  the last 400 ms before a reload are lost; an unreadable draft blocked its request from opening; open-setting writes
  could arrive out of order; a draft could restore a deleted folder; orphan drafts kept their body files; an unused
  parameter.
- **Disposition:** fix now — done in Phase 4, except the 400 ms loss: accept (recorded in Phase 3: a write outliving
  the page needs `keepalive`, capped at 64 KB, and a separate client path). One more `/code-review` pass is owed.

### F2 — `environments.spec.ts` keyboard scenario fails intermittently on `main`

- **Severity:** minor
- **Category:** verification
- **Finding:** "the environment menu is driven by keyboard…" failed in 2 of 3 runs on `main` before this change.
- **Disposition:** accept — pre-existing; not part of this change. A debug change if it keeps failing.

### F3 — second /code-review pass: 7 findings

- **Severity:** major (3), minor (4)
- **Category:** verification
- **Finding:** draft body files piled up in the bucket on every rewrite; edits in the last 400 ms before a reload are
  lost (again); Save as new left the original's draft when the form changed meanwhile; a draft folder missing from
  the list; Discard did not end a pending open; a reload's reopen can pull the user back from another view; the sweep
  could delete a draft written during it.
- **Disposition:** fix now — the body files, Save as new, the folder list, Discard and the sweep cutoff, done in
  Phase 5. Accept — the 400 ms loss (as in F1) and the reopen after a view change (the form was untouched; the user
  sees the request they had open). No third `/code-review` pass: rule 5 is not met for Phase 5's renderer fixes.

## Lessons candidates

- None new. The overloaded-machine failures match the 2026-12-09 observation (rerun alone, record the load).

## For the archive record

- Drafts live beside saved requests in MongoDB; the sweep had to learn about them, or a large draft body would have
  been deleted within an hour.
- A stale draft write is hidden by the next render's "nothing unsaved" delete; only a reload shows it, so (e) reloads.
