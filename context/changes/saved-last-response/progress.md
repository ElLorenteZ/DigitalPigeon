---
change_id: saved-last-response
produced-by: lz-e2e
plan: plan.md
updated: 2026-12-12
---

# Progress: Opening a saved request shows the latest call sent from it

## Phase 1 — The server answers "the newest call with a completion sent from saved request X, under environment E"

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

**Changed**
- `src/core/call-store.ts` — `getLatestCall(savedRequestId, environmentId, inFlight)`: sends filtered by
  `savedRequestId` and `inEnvironment`, newest first by `sentAt`; the first with a completion is read with bodies and
  returned through `toCall`; `null` when none. Reads only.
- `src/shared/ipc-contract.ts` — channel `getLatestCall` (`pigeon:get-latest-call`), `GetLatestCallInputSchema`
  (strict: `savedRequestId` min 1, optional `environmentId` min 1), `PigeonApi.getLatestCall` answering `GetCallResult`.
- `src/server/ipc.ts` — handler as for `getCall`: validate, "Database not running" when not up, `toDetail`.
- `src/renderer/api.ts` — `getLatestCall` client entry.
- `src/core/call-store.int.test.ts` — `describe('getLatestCall')`, 5 tests: newest with a completion and its full body;
  environment filter; an error completion counts; `null` with no calls; sends and completions deep-equal after reads
  (T1.1). The T1.1 store-method list gains `getLatestCall` (a read; the test exists to catch an update method).
- `src/server/ipc.int.test.ts` — 2 tests: the newest call through the operation, with a replay newest, plain bytes,
  `null` before any send and under an unknown environment; refusals of 6 bad inputs and "Database not running".
- `src/server/http.int.test.ts` — the all-operations test answers `getLatestCall` through HTTP (`:320` requires one
  entry per channel).

**Red runs**

Each test was written first and run red before the code existed:
`store.getLatestCall is not a function` (5 failed); `no handler for undefined` (2 failed, `channels.getLatestCall`
undefined); the all-operations test failed listing `"pigeon:get-latest-call"` as missing.

Guards removed one at a time, each mutation counted first (standing rule 9), file restored after (diff stat unchanged):

```
--- completion skip removed                       count=1
     × is the newest call from the saved request that has a completion, with its full body
--- environment filter removed                    count=1
     × with an environment, only calls recorded under it count
--- saved request filter removed                  count=1
     × is the newest call … / × with an environment … / × is null for a saved request with no calls
--- newest-first sort reversed                    count=1
     × is the newest call … / × a call answered with an error counts as the newest
--- input validation bypassed (ipc.ts)            count=1
     × getLatestCall refuses input that is not a saved request id, and says when the database is not running
--- database check removed (getLatestCall handler)  located after the handler's start
     × getLatestCall refuses input that is not a saved request id, and says when the database is not running
```

**Verification**

```
$ npm run test:integration
 Test Files  16 passed (16)
      Tests  456 passed (456)
$ npm run typecheck
(no errors)
$ npm run test:unit
      Tests  566 passed (566)
$ npm run lint
All matched files use the correct format.
```

PASS — the read returns the newest call with a completion for a saved request, filtered by environment, and changes
nothing.

**Drift:** decision — A1 settled by reading and by test: a replay keeps the original's `savedRequestId`
(`src/core/send.ts:283-289`), so a replay of a saved request's call is its newest call (`ipc.int.test.ts`). The T1.1
store-method list in `call-store.int.test.ts` was edited to include `getLatestCall`; not named in the plan.

## Phase 2 — Opening a saved request shows that call, or "Not sent yet", or why it could not be loaded

- **Executor:** lz-e2e (routed by lz-tdd)
- **Status:** done
- **Started:** 2026-12-12
- **Finished:** 2026-12-12

**Gate**

All six risks pass the gate: each is UI state, answer order or what is in view after an action (T2.9, T2.10), with no
lower test layer. The read itself was routed to lz-tdd in Phase 1 (T2.3). None declined.

**Changed**
- `src/renderer/app.tsx` — `openSaved`, after the form is set: bumps `originSeq` (a running Send or Replay no longer
  lands), clears `result`, `pickedFor`, `resultFrom`, then asks `getLatestCall` with the environment selected at the
  open. A call becomes `result` and is recorded in `quietResult`; none sets `savedNotSent`; a failed answer, an
  unreadable call or one with no completion sets `latestError`. State `savedNotSent`, `latestError` and helper
  `endSavedShow`, called by `run`, `editCall`, `openTemplate`, `newForm` and `openSaved`. Refs `runCount` (bumped by
  `run`) and `runOrigin` (the `originSeq` a run started at). The scroll-to-response effect skips `quietResult`. The
  in-flight notice shows only while `runOrigin === originSeq`. The response area renders "Not sent yet" with the
  saved-request line, or `latest-error`.
- `src/renderer/request/form-origin.tsx` — `NotSentPanel` takes `explain`; the Edit copy's line is the default.
- `e2e/saved-last-response.spec.ts` (new) — scenarios (a)–(f) from the plan; (a) runs in a 1100×500 window.
- `context/foundation/test-strategy.md` — T2.9 and T2.10 coverage cells name the new scenarios; T2.3 names the
  `getLatestCall` tests (standing rule).

**Red runs**

Against the build before the renderer change: (a) received `201 Created` where `200` was expected; (b) "Not sent yet"
not found; (e) `latest-error` not found; (f) "target response" not found; (c) failed in its own setup (an option
locator), so its red is the guard run below; (d) passed, as nothing replaced the response yet; its red is the guard run
below.

Guards removed one at a time with `scratchpad/red.py` (build, run one scenario, restore), each mutation counted first
(standing rule 9):

```
=== scroll skip removed (result !== quietResult.current)          count=1
    Error: expect(locator).toBeInViewport() failed — Received: viewport ratio 0          (a)
=== not-sent flag removed (setSavedNotSent(true))                 count=1
    Error: expect(locator).toBeVisible() failed — not-sent                                (b)
=== environment filter removed (environmentAtOpen === null → true) count=1
    Error: expect(locator).toBeVisible() failed — not-sent                                (c)
=== open token removed (runsAtOpen !== runCount.current)          count=1
    Expected substring: "fresh response" — Received: "…200 OK … old response"              (d)
=== originSeq bump removed                                        count=1
    Error: expect(locator).toHaveCount(expected) failed — Expected: 0, Received: 1 (in-flight)  (f)
```

The first scroll red run, in the 800 px window, passed: the response panel ended at 704 px, so nothing scrolled with
or without the skip. (a) was changed to a 500 px window and the red run repeated (above).

**Verification**

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3
  18 passed (13.7s)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
(typecheck: no errors) · All matched files use the correct format.
      Tests  566 passed (566)
      Tests  456 passed (456)
  191 passed (2.7m)
```

PASS — six scenarios × 3 runs, each guard shown red, full gates clean. A3: no existing scenario failed.

**Drift:** decision — the plan guarded the open's answer with `latestSavedOpen`; that token is also bumped by
`changeForm`, so typing right after an open would have dropped the last response. The answer is dropped instead when
the form was replaced (`formIdentity`) or a Send or Replay started (`runCount`) since the open. Typing keeps it.
decision — an unreadable latest call, or one with no completion, shows `latest-error` rather than "Not sent yet"; the
plan named only the failed answer. decision — the in-flight notice condition is `runOrigin === originSeq` in addition
to the Edit copy's `notSent`, rather than a separate flag.
