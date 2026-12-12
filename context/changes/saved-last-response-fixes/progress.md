---
change_id: saved-last-response-fixes
produced-by: lz-e2e
plan: plan.md
updated: 2026-12-12
---

# Progress: Fix the open code-review findings of saved-last-response

## Phase 1 — the last-call read uses an index and passes over an unreadable newest call (items 6, 9)

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

**Changed**
- `src/core/call-store.ts` — `ensureIndexes` creates `{ savedRequestId: 1, sentAt: -1 }` on `sends`. `getLatestCall`
  keeps the first unreadable call it meets and continues; it returns the first readable call with a completion, else
  the kept unreadable one, else `null`.
- `src/core/call-store.int.test.ts` — in `describe('getLatestCall')`: "sends are indexed by saved request and time";
  "an unreadable newest call is passed over for an older readable one; alone, it is returned" (completions with
  `schemaVersion: 99` inserted through the raw collection).

**Red runs**

Written first and run red: the index test failed with `expected [ { _id: 1 }, { sentAt: -1 } ] to deep equally
contain { savedRequestId: 1, sentAt: -1 }`; the pass-over test with `expected null to be 'u-old'` (the unreadable
`u-bad` was returned).

Each change removed after green, the mutation counted first (rule 9), file restored (diff stat unchanged):

```
--- index removed              count=1   × sends are indexed by saved request and time
--- pass-over removed          count=1   × an unreadable newest call is passed over …; alone, it is returned
--- lone unreadable dropped    count=1   × an unreadable newest call is passed over …; alone, it is returned
```

**Verification**

```
$ npm run test:integration
      Tests  458 passed (458)
$ npm run typecheck
(no errors)
```

PASS — the read is indexed and returns an older readable call over an unreadable newer one.

**Drift:** none

## Phase 2 — running sends and opens (items 1, 2, 8)

- **Executor:** lz-e2e (routed by lz-tdd)
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

**Gate:** answer order and UI state (T2.10); no lower layer. None declined.

**Changed**
- `src/renderer/app.tsx` — `run(invoke, from, owner)`: the owner `{ savedRequestId, label }` comes from the caller
  (Send: `formLink?.id` and the form's method and path; the call view's Replay: `opened.send.savedRequestId` and the
  call's method and path) and is held in `running` state with the `originSeq` it started at; `landCount` counts
  landed results. `bumpOrigin()` bumps `originSeq` and its state copy `originEpoch` (used by Edit, the call view's
  Replay and `openSaved`). `openSaved` bumps only when the running send's `savedRequestId` differs from the opened id.
  `loadLastCall(savedRequestId, environmentId)` extracted from `openSaved`; its answer is dropped when a later load
  began, the form was replaced, or a run started or landed. `OtherSendNotice` (`data-testid="other-send"`) shows while
  `running.origin !== originEpoch`; the in-flight notice shows while they are equal (state, not refs: item 8).
- `e2e/saved-last-response.spec.ts` — `holdBeforeServer(channel)` (holds the request before it reaches the server, so
  nothing is recorded until release); scenarios (g), (h), (n).

**Red runs**

Before the code: (g) failed at the in-flight notice after reopening; (h) and (n) found no `other-send`.
Guards removed (red.py: build, one scenario, restore; mutation counted first):

```
=== owner check removed (always bump)        count=1   (g) in-flight toBeVisible failed (line 329)
=== other-send notice removed                count=1   (h) "GET /x-running" not found (line 353)
=== replay owner from formLink               count=1   (n) "GET /replay-source" not found (line 389)
```

(g)'s red run fails at the in-flight notice, before its landing assertion; both rest on the one owner check.
Item 8 (state instead of refs) has no separate red run: it changes how the condition is read, not what it decides.

**Verification**

```
$ npm run build && npx playwright test e2e/saved-last-response.spec.ts
  9 passed (6.6s)
```

PASS — (a)–(f) unchanged, (g), (h), (n) pass. Repeat runs: Phase 4 (the whole spec).

**Drift:** decision — `OtherSendNotice` also shows under an Edit copy made while a send runs (Edit bumps the origin
too); the plan named only opens. decision — loads carry their own counter (`lastCallLoad`), so two quick environment
choices keep the later answer; not named in the plan.

## Phase 3 — form replacements and the database down (items 4, 5, 7)

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

**Changed**
- `src/renderer/app.tsx` — `dropLoaded()` clears `result`/`pickedFor` when the result is the one an open loaded
  (`quietResult`), called by `newForm`, `openTemplate`, and `saveForm` when the link's id changes (Save as new).
  `loadLastCall` returns after clearing when `statusRef.current?.status !== 'up'`. An effect on `statusUp` runs
  `loadLastCall` when the form is linked and shows nothing (no result, no "Not sent yet", no error) and no send runs.
  Refs `statusRef`, `resultRef`, `savedNotSentRef`, `latestErrorRef`.
- `e2e/saved-last-response.spec.ts` — (i) New and a template open (one OpenAPI template imported through the dialog),
  (j) Save as new, (k) `dbStatus` stubbed down, then restored.

**Red runs**

Before the code: (i), (j), (k) each failed on `result` count 1 where 0 was expected. Guards removed:

```
=== New's drop removed            count=1   (i) result toHaveCount(0) failed (line 418)
=== template's drop removed       count=1   (i) result toHaveCount(0) failed (line 446)
=== Save as new's drop removed    count=1   (j) result toHaveCount(0) failed (line 457)
=== status skip removed           count=1   (k) result toHaveCount(0) failed (line 474)
=== status-up reload removed      count=1   (k) "loaded down body" not found (line 482)
```

**Verification**

```
$ npm run build && npx playwright test e2e/saved-last-response.spec.ts
  12 passed (12.0s)
```

PASS — (i), (j), (k) pass with the earlier nine. Repeat runs: Phase 4 (the whole spec).

**Drift:** none

## Phase 4 — environment choice and completed delete (items 3, 10)

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

**Changed**
- `src/renderer/app.tsx` — the environment menu's `onChoose` runs `loadLastCall(link.id, id)` with the chosen id when
  the form is linked and no send runs. `deleteLater`'s completion, after `done.ok`, reads `resultRef` and
  `formLinkRef` (not the click's closure): when the shown result is the deleted call it reloads the linked request's
  last call, or clears the result.
- `e2e/saved-last-response.spec.ts` — (l) two environments, a Send under the first, switch: "Not sent yet", switch
  back: the call; (m) the shown call deleted from the strip: the older one shows after the window; (o) a delete
  completing after another saved request was opened leaves that request's call.
- `context/foundation/test-strategy.md` — T2.10 and T2.3 coverage cells (rule 4).

**Red runs**

Before the code: (l) "Not sent yet" not found; (m) still showed "second deleted"; (o) passed (its guard is the
current-state read, shown below).

```
=== env-choice reload removed                     count=1   (l) not-sent toBeVisible failed (line 515)
=== env-choice reload reads the stale ref         count=1   (l) not-sent toBeVisible failed (line 515)
=== delete reload removed                         count=1   (m) "first kept" not found (line 539)
=== delete completion reads click-time values     count=1   (o) "during body" not found, received "before first"
```

**Verification**

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3
  3 failed / 42 passed (1.8m) — first run; three toContainText failures, details not kept
  45 passed (1.5m)
  45 passed (1.5m)
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=5
  75 passed (2.5m)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
(typecheck: no errors) · All matched files use the correct format.
      Tests  566 passed (566)
      Tests  458 passed (458)
  200 passed (2.8m)
```

PASS, with one open item — the first 3× run failed three times with `toContainText`; the output was not kept and the
failure did not recur in 165 later scenario runs (load average 3.0–3.6). It is recorded here as unexplained, not as
machine load.

**Drift:** none. `/code-review` on the result (plan Done-when, standing rule 5) has not run yet.

## Phase 5 — /code-review fixes (review.md F5, items 1–9)

- **Executor:** lz-tdd (store) and lz-e2e (renderer)
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

Not in `plan.md`: added after `/code-review` found nine defects in Phases 1–4 (review F5, author: fix all nine).

**Changed**
- `src/core/call-store.ts` — `LATEST_UNREADABLE_LIMIT = 20`: `getLatestCall` returns the first unreadable call after
  passing over more than that many (item 6); an `exclude` list of ids is passed over (`_id: { $nin }`, item 7).
- `src/shared/ipc-contract.ts`, `src/server/ipc.ts` — `excludeIds` (≤ 500 ids) on `getLatestCall`.
- `src/renderer/app.tsx` —
  - `belongsHere(run, linkId, originNow)`: a run that belongs to a saved request shows while the form is linked to
    it, whatever was opened between; otherwise the `originSeq` rule. Used by `land`, the in-flight and other-send
    notices (items 1, 4). `openSaved` always bumps; `openSaved`, `saveForm`, New, Edit and a template open set
    `formLinkRef` at once, so a run landing before the next render reads the new link.
  - `reloadLastCall`: environment change, completed delete and database-up reloads skip only for the form's own
    running send and then run when it ends (`reloadAfterRun`), not for another request's (item 2).
  - The database-up effect also reloads over a load error (item 3).
  - `loadLastCall` keeps `resultFrom` while the form's own run is going (item 5) and passes `heldRef` ids as
    `excludeIds` (item 7).
  - The environment reload moved from `onChoose` to an effect on `environmentId`, so a fallback after the chosen
    environment is deleted reloads too; `followDetected` marks its move (`autoMove`), which does not reload (item 9).
  - The "Screen 03" comment back on `InFlightNotice` (item 8).
- `src/core/call-store.int.test.ts` — the cap and exclude tests; the T1.1 export list gains `LATEST_UNREADABLE_LIMIT`
  (a constant, not an update path).
- `src/server/ipc.int.test.ts` — `excludeIds` passed through; three refusals.
- `e2e/saved-last-response.spec.ts` — (q), (r), (s), (t), (p), (u); `holdBeforeServer.restore` settles the held
  request before unrouting.
- `context/foundation/test-strategy.md` — T2.10 and T2.3 cells (rule 4).

**Red runs**

Store (redv.py, counted first): cap removed → × "at most LATEST_UNREADABLE_LIMIT…"; exclude removed → × "calls
named in exclude…"; handler dropping `excludeIds` → × the ipc replay test. The cap test was first red for a missing
constant; the constant was added alone and the test seen red for the right reason before the cap.

Renderer (red.py: build, one scenario, restore; counted first):

```
=== ownership removed (origin only) → (q)   count=1   other-send toHaveCount(0) failed (line 606)
=== ownership removed (origin only) → (t)   count=1   "GET /copy-during" not found (line 687)
=== reload skips on any run → (r)           count=1   not-sent toBeVisible failed (line 636)
=== DB-up skips on a load error → (s)       count=1   "error up body" not found (line 670)
=== exclude of held calls removed → (p)     count=1   not-sent toBeVisible failed (line 724)
=== choice-only reload, no effect → (u)     counts 1 1   "kept body" not found (line 760); (l) passed
```

Invalid first reds, redone: (r) first failed on a harness error (the stub restored while its request was held, then
"Route is already handled"), not on the behaviour; the helper now settles before unrouting and the guard run above
is the valid red. (p) first passed without the fix (both deletes completed close together); it now holds the second
delete's answer. A first (s) mutation matched nothing (count=0, reflowed line) and was redone. A first (u) mutation
removed every environment reload and failed at the choice step; the run above restores the choice-only reload.
Item 5 has no scenario: with the form linked after an open, `resultFrom` is read only for Edit copies.

**Verification**

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3   (full output in scratchpad rep-p5.txt)
  63 passed (2.3m)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
(typecheck: no errors) · Finished … 150 files
      Tests  566 passed (566)
      Tests  460 passed (460)   — after the T1.1 export list update; first run 1 failed (LATEST_UNREADABLE_LIMIT)
  206 passed (3.1m)
```

PASS — 21 scenarios × 3 clean; full gates clean.

**Drift:** decision — Phase 5 added to the plan's four phases (review F5). decision — the environment reload is an
effect on `environmentId` rather than the `onChoose` handler (item 9 needs non-choice changes). decision —
`followDetected`'s move is skipped through `autoMove`; no scenario covers that skip. `/code-review` once more on
the result is owed (rule 5).

## Phase 6 — third /code-review fixes (review.md F6, items 1–8)

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

Not in `plan.md`: added after the third `/code-review` pass (review F6, author: "Fix all 8, review again").

**Changed**
- `src/renderer/app.tsx` —
  - `followDetected` marks `autoMove` only when the form that sent is on screen (item 1).
  - `newForm` and `openTemplate` call `bumpOrigin()`, so a running send of the form before is named, not landed
    (item 2).
  - `reloadAfterRun` holds the saved request id it was asked for; the deferred reload runs only if the form is
    still linked to it (item 3).
  - `deleteSaved` and `deleteFolder` set `formLinkRef` to null with the unlink (item 4).
  - Save as new from a linked form calls `reloadLastCall(done.id, …)`; a first save of an unlinked form does not
    (item 5).
  - `excludeIds` is the 500 most recently held ids (item 6).
  - `latestErrorRef` removed (item 8).
- `src/core/call-store.ts` — the comment on `LATEST_UNREADABLE_LIMIT` states what the code does: at most that many
  passed over, the next unreadable one ends the search, calls with no completion are not capped (item 7: comment
  reworded, code unchanged).
- `e2e/saved-last-response.spec.ts` — (v), (w), (x), (y).
- `context/foundation/test-strategy.md` — T2.10 cell.

**Red runs**

Before the code: (v) in-flight count 1 under New (line 778); (w) "pick old" replaced by "pick new" (line 825); (x)
the select moved but "det shown body" not found (line 853); (y) "Not sent yet" not found (line 870). Guards removed
(red.py, counted first):

```
=== New's bump removed → (v)                         count=1   in-flight toHaveCount(0) failed (line 778)
=== put-off reload for any linked request → (w)      count=1   "pick old" not found (line 825)
=== autoMove marked for any sender → (x)             count=1   "det shown body" not found (line 853)
=== Save as new reload removed → (y)                 count=1   not-sent toBeVisible failed (line 870)
```

No scenario: the template's `bumpOrigin` (same rule as New's), item 4 (a landing before the next render), item 6
(500+ held calls), items 7 and 8 (comment, dead ref).

**Verification**

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3   (full output: scratchpad rep-p6.txt)
  75 passed (2.6m)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
(typecheck: no errors) · Finished … 150 files
      Tests  566 passed (566)
      Tests  460 passed (460)
  210 passed (3.2m)
```

PASS — 25 scenarios × 3 clean; full gates clean.

**Drift:** decision — Phase 6 added (review F6). decision — item 7 resolved by rewording the comment; calls with no
completion stay uncapped. `/code-review` once more on the result is owed (rule 5).

## Phase 7 — fourth /code-review fix (review.md F7 item 1)

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-13

Not in `plan.md`: a regression introduced by Phase 5's ownership rule (review F7 item 1; author: "Fix 1, accept 2–4,
merge").

**Changed**
- `src/renderer/app.tsx` — `belongsHere` is now "origin unchanged since the run started, or the form is linked to the
  run's saved request": a Replay from the call view of another request's call lands under the form it started from,
  as before Phase 5. `saveForm` bumps the origin on Save as new (`relinked`), so a running send of the original stays
  named (keeps (t)).
- `e2e/saved-last-response.spec.ts` — (z).
- `context/foundation/test-strategy.md` — T2.10 cell.

**Red runs**

Before the code: (z) `other-send` count 1 (line 893). Guards removed (red.py, counted first):

```
=== origin clause removed → (z)          count=1   other-send toHaveCount(0) failed (line 893)
=== Save as new bump removed → (t)       count=1   "GET /copy-during" not found (line 689)
```

**Verification**

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3   (full output: scratchpad rep-p7.txt)
  78 passed (2.6m)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
(typecheck: no errors) · Finished … 150 files
      Tests  566 passed (566)
      Tests  460 passed (460)
  211 passed (3.2m)
```

PASS — 26 scenarios × 3 clean; full gates clean.

**Drift:** decision — Phase 7 added (review F7). `/code-review` on this fix is owed (rule 5; author: one more pass on
the fix, then PR and merge).

## Phase 8 — fifth /code-review fixes (review.md F8 items 2, 3, 5)

- **Executor:** lz-tdd (store) and lz-e2e (renderer)
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

Not in `plan.md`: review F8 (author: "Fix 2, 3, 5; merge").

**Changed**
- `src/core/call-store.ts` — `getLatestCall` awaits `ensureIndexes()` first, so an open before any send of the
  session reads with the `{ savedRequestId, sentAt }` index (item 2).
- `src/core/call-store.int.test.ts` — "the last-call read creates its index on a store that has not written yet".
- `src/renderer/app.tsx` — the database-up effect skips while the form's own run is going (`belongsHere`), so no
  reload is put off to replace that run's response (item 3).
- `e2e/saved-last-response.spec.ts` — (aa): a stubbed failing lookup after release would show if a reload ran.
- `context/foundation/test-strategy.md` — revision line names (g)–(z), (aa) (item 5); T2.10 cell gains (aa).

**Red runs**

Before the code: the index test failed with `MongoServerError: ns does not exist` (no read created anything); (aa)
"up newer" not found (line 932). Guards removed (counted first):

```
--- ensureIndexes on read removed     count=1   × the last-call read creates its index …
=== own-run skip removed → (aa)       count=1   "up newer" not found (line 932)
```

**Verification**

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3   (full output: scratchpad rep-p8.txt)
  81 passed (2.8m)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
(typecheck: no errors) · Finished … 150 files
      Tests  566 passed (566)
      Tests  461 passed (461)
  212 passed (3.3m)
```

PASS — 27 scenarios × 3 clean; full gates clean.

**Drift:** decision — Phase 8 added (review F8). No `/code-review` pass after these fixes, by the author's choice
(review F8 disposition; standing rule 5 not met for Phase 8).
