---
change_id: saved-last-response-fixes
status: draft
produced-by: lz-plan
created: 2026-12-12
updated: 2026-12-12
revised: 2026-12-12 — plan review (REVISE): the run's owner comes from its caller (Replay); the load takes the environment id; the delete completion reads current state; reload when the database comes up (author)
inputs: [change.md, context/archive/saved-last-response/ (record.md, raw/review.md F4), answers 2026-12-12, plan review 2026-12-12]
---

# Plan: Fix the open code-review findings of saved-last-response

## Approach

The renderer keeps one shown result, `result`, and one running Send or Replay at a time (`inFlightId`,
`src/renderer/app.tsx`). The findings come from three facts the first change left implicit: which saved request a
running send belongs to, which saved request the shown result belongs to, and whether the shown result was loaded by
an open. This plan records them once and derives each fix from them:

- **The run's owner.** `run` takes its owner from its caller and records it at start: Send passes `formLink?.id` and
  the form's method and path; a Replay from the call view passes the replayed call's `send.savedRequestId`
  (`src/core/call-schema.ts:37`) and its method and path. With them it records the `originSeq` it started at — the last one in state, not a ref (item 8). `openSaved` bumps
  `originSeq` only when the running send does not belong to the request being opened (item 1); otherwise the send's
  response lands under it. A landing result also ends any pending last-call answer, so an older call cannot replace a
  newer response.
- **A running send that is not this form's.** While one runs and its origin is stale, the response area shows a
  notice naming it ("GET /flying is still sending…"); Cancel stays in the bar and the notice says that Cancel stops it
  (item 2; author: "Say what is running").
- **The shown result's owner.** A result loaded by an open (`quietResult`, already present) is cleared by New, a
  template open and Save as new (items 4, 5). A user's environment choice while the form is linked to a saved request,
  with no send running, re-runs the last-call load for the new environment, after a Send too (item 3; author:
  "Whenever B is linked"). `followDetected`'s automatic move does not reload. When a deleted call's removal completes
  and it is the shown result, the result is cleared and, if the form is linked, the last call is loaded again (item
  10); during the undo window `ResultView`'s existing "deleted" state applies.
- **The database down** (item 7): the last-call load skips `getLatestCall` when the status is not `up`; the area
  stays empty and `SystemNotice` speaks. When the status becomes `up` and the form is linked to a saved request with
  nothing shown (no result, no "Not sent yet", no error) and no send running, the load runs (author, 2026-12-12:
  "Reload when up").
- **Store** (items 6, 9): an index `{ savedRequestId: 1, sentAt: -1 }`; `getLatestCall` returns the newest readable
  call with a completion and an unreadable one only when no readable one exists.

The last-call load moves out of `openSaved` into one function, `loadLastCall(savedRequestId, environmentId)`, used by
the open, the environment reload, the delete reload and the database-up reload, guarded as today by `formIdentity`
and the run counter. It takes the environment id as a parameter: `currentEnvironment` is a ref updated during render
(`src/renderer/app.tsx:230-231`), so inside the menu's `onChoose` it still holds the previous id; the open passes the
current one, a choice passes the chosen one.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Several sends in flight at once, so B can send while A runs | Rejected by the author (2026-12-12). `run`, Cancel, the in-flight notice and `inFlightId` assume one send; a second running send changes all four. |
| Hide Cancel when the running send is not this form's | The send would be uncancellable from the screen that shows it; the author chose to name it instead. |
| Reload on environment change only until a Send (or only for an open-loaded result) | Rejected by the author: the area means "this saved request's last call under the selected environment" in every case. |
| Reload on every environment change, including `followDetected`'s automatic move | After a full-URL send the move would reload the call just received, re-render and scroll; the user did not choose it. |
| Track the shown result's owner by comparing `result.send.savedRequestId` with `formLink` | Covers items 4/5 but also clears a response the user just sent from the original before Save as new; the open-loaded marker (`quietResult`) is narrower and already exists. |
| Leave the area empty after the database comes up until the request is reopened | Rejected by the author (2026-12-12): "Reload when up". |
| Take the Send/Replay owner from `formLink` for every run | A Replay from the call view sends another request's call; reopening the linked request would then show that call's response (plan review). |
| Fix item 9 by showing "a newer call could not be read" with the older call | A second message type for a corrupted record; History already lists the unreadable row. |
| Replace the per-send loop in `getLatestCall` with an aggregation (`$lookup`) | The index removes the full scan; the loop then reads one or two documents for a sent request. An aggregation changes the read shape for no measured gain. |

## Out of scope

- Several sends in flight at a time.
- Reloading for an Edit copy or a template form on an environment change: only a form linked to a saved request.
- Clearing a result the user sent (not loaded by an open) on New, a template open or Save as new: unchanged.
- Changes to `ResultView`'s deleted state during the undo window.
- The responses strip's own reload logic.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | `ensureIndexes` runs before reads in a used database: it runs on the first insert (`src/core/call-store.ts:54,59`), so an index added there exists once any send is recorded. A fresh database with no sends has nothing to scan. | Phase 1's index test reads indexes after an insert; no phase stalls. | no |
| A2 | Each `run` caller knows the saved request its send belongs to: Send has `formLink` (`onSend` passes `savedRequestId: formLink.id`, `src/renderer/app.tsx:1670`); the call view's Replay has `opened.send` with its optional `savedRequestId` (`src/core/call-schema.ts:37`; Replay at `src/renderer/app.tsx:1738-1746`). | Item 1 has no owner to compare; Phase 2 stalls. | yes — verified by reading both call sites. |
| A3 | A deleted call's removal completes in `deleteLater`'s timer with `done.ok` (`src/renderer/app.tsx:1118-1140`); `held` drops it there. | Item 10's reload has no hook; Phase 4 stalls. | yes — verified by reading. |
| A5 | `deleteLater`'s timer runs about 5 s after the click (`UNDO_WINDOW_MS`), with `result` and `formLink` captured at the click (`src/renderer/app.tsx:1095-1143`). | A completion acting on captured values clears or reloads against a request opened during the window. | yes — Phase 4 clears through a functional `setResult` that compares the current result's id, and reads the link from a ref. |
| A4 | The undo window can be shortened or waited out in e2e without a sleep: the existing delete specs wait on the toast leaving. | Item 10's scenario needs a sleep; Phase 4 picks another observable. | no |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The last-call read uses an index and passes over an unreadable newest call | `src/core/call-store.ts`, `src/core/call-store.int.test.ts` | lz-tdd | `npm run test:integration` |
| 2 | A running send is shown under the request it belongs to, and named under any other | `src/renderer/app.tsx`, `e2e/saved-last-response.spec.ts` | lz-e2e | `npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3` |
| 3 | A last response loaded by an open is cleared by New, a template open and Save as new, and none loads while the database is down | `src/renderer/app.tsx`, `e2e/saved-last-response.spec.ts` | lz-e2e | same |
| 4 | The shown last call follows an environment choice and a completed delete | `src/renderer/app.tsx`, `e2e/saved-last-response.spec.ts`, `context/foundation/test-strategy.md` | lz-e2e | same, then the full gates |

### Phase 1 — the last-call read uses an index and passes over an unreadable newest call (items 6, 9)

**Changes:** `ensureIndexes` adds `sends.createIndex({ savedRequestId: 1, sentAt: -1 })`. `getLatestCall` keeps the
first unreadable call it meets and continues; it returns the first readable call with a completion, else the kept
unreadable one, else `null`.

**Verification:**

```
$ npm run test:integration
expected: new cases pass — after an insert, sends.indexes() lists { savedRequestId: 1, sentAt: -1 }; a newest call
whose completion fails its schema is passed over for an older readable one; a saved request whose only call is
unreadable returns it as unreadable. Existing getLatestCall tests unchanged. Each shown red with its change removed,
the mutation counted first (rules 3, 9).
```

**Done when:** the integration suite passes with those cases and typecheck is clean.

**Executor:** lz-tdd — store behaviour specifiable before it exists (T2.3 layer).

### Phase 2 — running sends and opens (items 1, 2, 8)

**Changes (`src/renderer/app.tsx`):** `run` takes `{ savedRequestId, label }` from its caller (Send: the form's link,
method and path; the call view's Replay: the replayed call's `savedRequestId`, method and path) and records them with
its `origin` in state at start, clearing them at the end. `loadLastCall` is extracted from `openSaved`. `openSaved` bumps `originSeq` (and its state copy) only when the running send's `savedRequestId`
differs from the opened id. A result landing from `run` bumps the counter the last-call answer checks. The in-flight
notice condition reads state. A notice `data-testid="other-send"` shows while a send runs whose origin is stale:
"<label> is still sending. Cancel stops it; Send is available when it ends."

**Verification:** e2e scenarios added to `e2e/saved-last-response.spec.ts`:
(g) open A, Send (held), open A again: when the send completes its response shows, not A's older call;
(h) a send from form X held, open B: `other-send` names X's method and path, Cancel is shown, and B's last call shows;
(n) the form linked to A, a call from saved request B opened in the call view and replayed (held), A opened: the
replay's response does not land under A and `other-send` names B's call;
(f) unchanged (X's response does not land under B).

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3
expected: all scenarios × 3 pass; (g), (h) and (n) shown red with the owner check, the notice and the Replay's owner
(replaced by `formLink`) removed
```

**Done when:** the spec passes three times and (g), (h), (n) were shown red.

**Executor:** lz-e2e — answer order and UI state (T2.10).

### Phase 3 — form replacements and the database down (items 4, 5, 7)

**Changes:** `newForm`, `openTemplate` and `saveForm` (when the saved request id changes: Save as new) clear
`result` and `pickedFor` when `result === quietResult.current`. `loadLastCall` returns without asking when
`status?.status !== 'up'`. An effect on the status runs `loadLastCall` when it becomes `up`, the form is linked, the
area shows nothing and no send is running.

**Verification:** scenarios (i) open A (loaded call), New: the area shows no response; same after opening a template;
(j) open A, Save as new as A2: no response under A2; (k) the status stubbed down (`stubOperation` on `channels.dbStatus`,
as `e2e/server-unreachable.spec.ts:50,74`), open a saved request with a call: no `latest-error`, the system notice
shows; restore the stub: the call shows once the status is up.
Same command; each shown red with its clear, skip or status reload removed.

**Done when:** as Phase 2.

**Executor:** lz-e2e.

### Phase 4 — environment choice and completed delete (items 3, 10)

**Changes:** the environment menu's `onChoose` calls `loadLastCall(formLink.id, chosenId)` when `formLink` is set and
no send is running. `deleteLater`'s completion clears through `setResult((current) => current is the deleted call ?
null : current)` and, when the form is linked (read from a ref, not the click's closure) and the result was cleared,
runs `loadLastCall` for the current link and environment.

**Verification:** scenarios (l) open the request from (c) under `latest-one`, switch to `latest-two`: "Not sent yet";
back to `latest-one`: the call; after a Send under `latest-one`, switching to `latest-two` shows "Not sent yet";
(m) open A with two calls, delete the shown call from the strip, let the undo window pass: the older call shows;
(o) delete A's shown call, open B before the window passes: B's last call stays when A's delete completes.
`context/foundation/test-strategy.md`: T2.10 cell extended with (g), (h), (n), (l), (m), (o); T2.3 with Phase 1 (rule 4).

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
expected: all clean
```

**Done when:** the spec passes three times, (l), (m) and (o) were shown red, the full gates pass, the rows are updated,
and `/code-review` has run on the result (standing rule 5).

**Executor:** lz-e2e.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| The reload on an environment choice races a Send started right after the choice | medium | medium | The load's run-counter guard drops the answer (T2.10); covered by the existing (d) pattern |
| Clearing on Save as new drops a response the user wanted | low | low | Only an open-loaded result is cleared (Alternatives row 5) |
| (m) depends on the undo window's length | medium | low | A4: wait on the toast leaving, as the existing delete specs do |
| A second unreadable-call fixture needs a hand-written invalid document | low | low | Phase 1 inserts it through the raw collection, as `call-store.int.test.ts` already does for "unreadable" |

## For the reviewer

- Item 1's owner check: a Replay of a call made from A counts as A's send (its `savedRequestId`), so reopening A
  during it shows its response. Settled by the plan review: the owner comes from `run`'s caller, not `formLink`.
- The status-up reload's condition "the area shows nothing": it must not fire over a "Not sent yet" or an error.
- Item 3 "after a Send too": a Send in flight when the choice is made is skipped (no reload); check that the send's
  later landing is what the user expects under the new environment.
- Phases 2–4 all edit `openSaved`'s load path; the extraction in Phase 2 is the seam the later phases reuse.

## References

- `context/archive/saved-last-response/raw/review.md` F4 — the ten findings.
- `context/archive/saved-last-response/record.md` §5 — load-bearing points of `openSaved`.
- `src/renderer/app.tsx` — `run`, `openSaved`, `newForm`, `openTemplate`, `saveForm`, `deleteLater` (`:1095-1143`),
  `chooseEnvironment` (`:1372`), the request bar's `inFlight` (`:1658`).
- `src/core/call-store.ts:36-46` — `ensureIndexes`.
- `e2e/server-unreachable.spec.ts:50,74` — the `dbStatus` stub pattern for (k).
