---
change_id: saved-last-response-fixes
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-12
updated: 2026-12-12
reviewed: main (merge-base b36a865) + working tree; 4 phases
delegated-to: /code-review, five passes 2026-12-12/13 (F5–F8); no pass after the Phase 8 fixes (author's choice)
---

# Review: Fix the open code-review findings of saved-last-response

## Verdict

**merge-with-fixes**, fixes done — five `/code-review` passes produced F5–F8; every finding is fixed (Phases 5–8, each
shown red) or accepted by the author (F7 items 2–4, F8 items 1 and 4). Phase 8's fixes had no further `/code-review`
pass, by the author's choice (standing rule 5 not met for them).

This review ran in the same session that planned and built the change. The reviewer wrote the code under review.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does
**not** cover general code correctness — logic errors, edge cases, efficiency, idiom.

General correctness was reviewed by `/code-review` (two runs, 2026-12-12). Its findings are F5.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | All 4 changed files are paths the plan named; none of the named paths left untouched. Two decisions recorded (the notice under an Edit copy, `lastCallLoad`); one unrecorded divergence (F3). |
| Convention compliance | 5/5 | AGENTS.md: storage stays in the server (index in `call-store.ts`), bodies rendered by the existing views, CSP untouched, tests on the test database. No new dependency. |
| Lessons compliance | 4/5 | Rule 3 (red with the guard removed): 3 store and 12 renderer guards shown red. Rule 9 (mutation counted): every red run counts 1. Rule 4: T2.3 and T2.10 cells updated. Rule 7: (f)'s History read filters by `/flying`. Rule 5 open (F1). |
| Verification completeness | 4/5 | 4/4 phases done; Phases 1 and 4 hold commands and output; Phases 2 and 3 hold red-run output but cite Phase 4 for the green run (F2). Full gates recorded (566 / 458 / 200). One unexplained failing run recorded (F4). |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| `other-send` notice under an opened saved request | Also under an Edit copy made while a send runs (Edit bumps the origin) | yes | decision |
| Load answer guarded by form identity and the run counter | Plus `lastCallLoad`: a later load wins over an earlier one | yes | decision |
| Delete completion clears "through a functional `setResult`" comparing the current result | Reads `resultRef.current` (last render) and calls `setResult(null)` | **NO** | decision, unrecorded (F3) |

## Findings

### F1 — `/code-review` on the result has not finished

- **Severity:** major
- **Where:** `src/renderer/app.tsx`, `src/core/call-store.ts`
- **Category:** lesson
- **Finding:** standing rule 5 and Phase 4's done-when require a `/code-review` pass on the code as it will merge.
  The pass was started and had not returned when this review was written.
- **Disposition:** fix now — pass done 2026-12-12; findings recorded as F5. Fixes from F5 need one more pass.
- **Because:** record its findings here when it returns; fixes it leads to need one more pass.

### F2 — Phases 2 and 3 cite Phase 4 for their green runs

- **Severity:** minor
- **Where:** `context/changes/saved-last-response-fixes/progress.md` Phases 2, 3
- **Category:** verification
- **Finding:** each phase holds its red runs, but its green verification reads "see Phase 4". The spec was run at
  each boundary (9 passed after Phase 2, 12 passed after Phase 3) and those outputs are not in the ledger.
- **Disposition:** fix now — done 2026-12-12: both runs added to `progress.md`.
- **Because:** add the two runs to the ledger, so each phase carries its own evidence.

### F3 — The delete completion reads a ref, not the functional update the plan named

- **Severity:** minor
- **Where:** `src/renderer/app.tsx` `deleteLater`
- **Category:** drift
- **Finding:** the plan said the completion clears through `setResult((current) => …)`. The code reads
  `resultRef.current` and `formLinkRef.current`, then clears or reloads. Not recorded as drift.
- **Disposition:** accept
- **Because:** both read state at completion time rather than at the click, which is what the plan review asked for;
  the ref form also gives the reload its link. (o) goes red when the completion reads the click's values.

### F4 — One 3× run failed three times, output not kept

- **Severity:** minor
- **Where:** `e2e/saved-last-response.spec.ts`
- **Category:** verification
- **Finding:** the first `--repeat-each=3` run reported 3 `toContainText` failures; which scenario failed is not
  known. 165 later scenario runs passed.
- **Disposition:** accept (author, 2026-12-12: "Accept, watch")
- **Because:** not reproduced in 165 runs. If it recurs, keep the output and open a debug change.

### F5 — /code-review findings

- **Severity:** major (items 1–5), minor (6, 7, 9), nit (8)
- **Where:** `src/renderer/app.tsx`, `src/core/call-store.ts`
- **Category:** verification
- **Finding:**
  1. Reopening a saved request during its own Send, after another open in between: the run's origin is stale, so its
     response never lands and the notice names the request's own send under it. (g) reopens directly and misses it.
  2. The environment-choice reload, the delete reload and the database-up reload skip while any send runs, including
     another request's that will never land here; nothing reloads after it ends.
  3. The database-up reload skips when a load error is showing, so an error from a load made just before the status
     turned down stays after it comes up.
  4. Save as new does not bump the origin: a running Send of the original lands under the new saved request.
  5. Reopening during the request's own Send clears `resultFrom`, so the landing result has no source for
     `belongsToCopy` and the Save handler.
  6. `getLatestCall` walks every completed send when none is readable (two queries each).
  7. The delete reload can show a call still held in its own undo window.
  8. The "Screen 03" comment of `InFlightNotice` now sits above `OtherSendNotice`.
  9. (pre-existing) An environment change that is not a user choice (the chosen one deleted) does not reload.
- **Disposition:** fix now, all nine (author, 2026-12-12: "1, 2, 4, 5 via ownership", "3: DB-up after an error",
  "6 + 7: scan cap, held calls", "8 + 9: comment, env fallback"). Then `/code-review` once more (rule 5).
  Done 2026-12-12: progress.md Phase 5; each item but 5 and 8 shown red with its fix removed. `/code-review` once
  more owed.

### F6 — /code-review once more (after the F5 fixes): 8 findings

- **Severity:** major (items 1–3), minor (4–8)
- **Where:** `src/renderer/app.tsx`, `src/core/call-store.ts`
- **Category:** verification
- **Finding:**
  1. `followDetected` marks `autoMove` whatever form sent: a full-URL send from A landing after B was opened moves the
     select and skips B's reload, so B shows a call from the old environment.
  2. New and a template open unlink the form without `bumpOrigin()`: a running send of A lands, with its notice, under
     the New or template form (`belongsHere` falls back to the origin rule).
  3. `reloadAfterRun` is a boolean: the deferred reload runs for whichever request is linked when the run ends,
     wiping a response picked from another request's strip.
  4. `deleteSaved` / `deleteFolder` unlink without updating `formLinkRef` at once.
  5. Save as new leaves the new request's area empty instead of loading its last call ("Not sent yet").
  6. `excludeIds` sends the first 500 held ids, in insertion order.
  7. The unreadable cap reads `LATEST_UNREADABLE_LIMIT + 1` calls; calls with no completion are not capped.
  8. `latestErrorRef` is never read.
- **Disposition:** fix now, all eight (author, 2026-12-12: "Fix all 8, review again"); then `/code-review` once more.
  Done 2026-12-12: progress.md Phase 6; items 1, 2, 3, 5 shown red with their fix removed; item 7 by a reworded
  comment. `/code-review` once more owed.

### F7 — /code-review fourth pass (after the F6 fixes): 4 findings

- **Severity:** major (item 1), minor (2–4)
- **Where:** `src/renderer/app.tsx`
- **Category:** verification
- **Finding:**
  1. Regression from F5: a Replay from the call view of a call made from saved request B, with the form linked to A,
     never shows its response; the user's own replay is named "still sending" and the area stays empty. Before, any
     replay landed (its origin matched).
  2. A put-off reload replaces the run's freshly landed response with a quiet copy, dropping its `resultFrom`.
  3. Calls excluded while held stay excluded after an Undo: the area shows an older call until reopened.
  4. A completed delete under an unlinked form clears `result` but leaves `resultFrom` and `quietResult`.
- **Disposition:** item 1 fix now; items 2–4 accept (author, 2026-12-12: "Fix 1, accept 2–4, merge").
  Item 1 done 2026-12-13: progress.md Phase 7, (z) shown red without the origin clause.
- **Because:** items 2–4 show a stale or reloaded copy of the right request's call and correct themselves on the next
  open or send; no wrong request's response is shown.

### F8 — /code-review fifth pass (on the F7 fix): 5 findings

- **Severity:** major (items 1–3), minor (4, 5)
- **Where:** `src/renderer/app.tsx`, `src/core/call-store.ts`, `context/foundation/test-strategy.md`
- **Category:** verification
- **Finding:**
  1. Undo does not reload: the restored newest call stays excluded from the shown area until reopened (same as F7
     item 3, accepted).
  2. The `{ savedRequestId, sentAt }` index is created only by `ensureIndexes`, which runs on inserts; opens before
     the first send of a session read without it (F6 item 6's goal).
  3. The database-up effect fires while the form's own run is going (`result` is null then); the put-off reload then
     replaces the response that just landed.
  4. A deleted call stays shown while its reload is put off for the form's own run (same class as F7 items 2 and 4).
  5. The test-strategy revision line names (g)–(o); the spec covers (g)–(z).
- **Disposition:** items 2, 3, 5 fix now; items 1 and 4 accept (author, 2026-12-13: "Fix 2, 3, 5; merge"), as F7
  items 3 and 2/4 were. No further `/code-review` pass after these fixes, by the author's choice (standing rule 5 not
  met for them).
  Items 2, 3, 5 done 2026-12-13: progress.md Phase 8, each shown red with its fix removed.

## Lessons candidates

- A failing run whose output was not kept cannot be diagnosed (F4). The `red.py` and repeat commands filter their
  output; a full copy to a file would have kept it. Prior incident not searched; `lz-lessons` decides.

## For the archive record

- One running send at a time stays the model; what changed is that each run carries its owner from its caller, so
  an open can tell its own send from another's.
- `loadLastCall` is the single path for opens, environment choices, completed deletes and the database coming up.
- Holding a request before it reaches the server (`holdBeforeServer`) is what makes "a send still running" testable:
  holding only the answer leaves the call already recorded, and the open then loads it.
