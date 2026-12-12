---
change_id: saved-last-response
status: draft
produced-by: lz-plan
created: 2026-12-12
updated: 2026-12-12
revised: 2026-12-12 — plan review (REVISE): scroll on open, a send in flight from the previous form, the http all-operations test, one spec file, the in-flight notice
inputs: [change.md, answers 2026-12-12, plan review 2026-12-12]
---

# Plan: Opening a saved request shows the latest call sent from it

## Approach

The server gains one narrow read, `getLatestCall({ savedRequestId, environmentId? })`, returning the same
`CallDetail` that `getCall` returns, or `null`. It finds the newest send with that `savedRequestId` (and that
`environment.id` when an environment is selected) that has a completion, reading with bodies, as `getCall` does
(`src/core/call-store.ts:64`). The renderer's `openSaved` (`src/renderer/app.tsx:661`) loads the form as now, then
asks for that call and puts it in the response panel as a `SendResult` `{ ok: true, send, completion }`, the shape
`ResultView` already renders (`src/renderer/response/result-view.tsx`; `src/shared/ipc-contract.ts:553`). The
responses strip, the Recorded chip and "Request as sent" then follow from `result` with no further change, because
they are derived from it (`src/renderer/app.tsx:919-951`).

The property that makes this the right shape: the response area keeps one source, `result`, and a stored call already
has the shape of a send's outcome. Nothing new is drawn for a found call. A saved request with no matching call shows
the existing "Not sent yet" panel (`src/renderer/request/form-origin.tsx:54`) with its own explanation line, so the
area never keeps another request's response.

The answer is guarded by the open's own token, `latestSavedOpen` (`src/renderer/app.tsx:522`): a Send, a form change,
an Edit or a later open bumps it (`endPendingEdit`), so a late answer never replaces a response produced after it.

The other direction is guarded too (author, 2026-12-12: "Keep B's last call"). A send still in flight from the previous
form does not land in the panel after an open: `openSaved` bumps `originSeq`, which `run`'s `land` already compares
(`src/renderer/app.tsx:497-500`), as an Edit does (`:589`). The send is still recorded in History. Its in-flight notice
is not shown under the opened request, for the same reason the Edit copy hides it (`:1622`).

An open keeps the form in view (T2.9). `showRequest` scrolls the form to the top (`src/renderer/app.tsx:892-900`); the
effect that scrolls the response into view on a new `result` or when the strip appears (`:953-955`) does not run for a
call loaded by an open, so a tall response does not push the URL out of view.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Reuse `searchCalls` with `savedRequestIds: [id]`, then `getCall` on the first hit | `searchCalls` reads every call in History into memory and computes six facets per call (`src/core/call-store.ts:263-279`) on each open; it returns no bodies, so a second round trip follows; and its first hit may have no completion, needing more logic in the renderer. |
| `listCalls` with a new `savedRequestId` filter | `listCalls` drives History and its mark; widening its input couples the sidebar's query to this feature and still returns a page, not one call with its body. |
| Remember the last `SendResult` per saved request in the renderer | Lost on reload and blind to calls sent from another tab or a replay; History is the record, so the read belongs to the server (AGENTS.md: HTTP and storage stay in the server). |
| Newest call from any environment | Rejected by the author (2026-12-12): the newest call under the selected environment, matching the strip, so switching environment does not show another server's answer as current. |
| Let a send in flight from the previous form land under the opened saved request (today's behaviour) | Rejected by the author (2026-12-12): the panel shows the opened request's own call; the send is still recorded in History. |
| Clear the area and show nothing when no call exists | Rejected by the author (2026-12-12): reuse the "Not sent yet" panel. |

## Out of scope

- Re-loading the shown call when the environment select changes after the open. The call shown is the one chosen at
  open time; Send or reopening picks again.
- Opening a template, New, or an Edit copy: unchanged.
- An index on `savedRequestId`. Single-user volumes (T3.5); a filter plus `sentAt` sort is enough.
- Changing what the responses strip lists.
- Calls with no completion (in flight, interrupted) are skipped, not shown as "In flight".

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | Every send from a saved request carries `savedRequestId` (`src/shared/ipc-contract.ts:106`, recorded by `send.ts`; covered by T1.2, `send.int.test.ts`). Replays keep the original's `savedRequestId`. | Replays would be missed, and the shown call could be older than the latest replay. Phase 1's test settles it by seeding a replay. | no — the read works either way; Phase 1 records which. |
| A2 | `ResultView`, the strip and the Recorded chip render correctly from a stored call put into `result` (same schema, `SendDocSchema` / `CompletionDocSchema`). `pickResponse` already does this for picked calls (`src/renderer/app.tsx:1195`). | Phase 2 renders a broken panel. | yes — verified by reading: `SendResultSchema` and `CallDetailSchema` share both doc schemas. |
| A3 | Existing e2e scenarios that open a saved request do not depend on the previous response staying on screen. | Those scenarios fail in Phase 2 and need their expectation changed, which is the intended behaviour change. A failing T2.9 viewport assertion (for example `e2e/saved-requests.spec.ts:139`) is never an expected change: it is a defect. | no — failures are inspected one by one, each recorded as an expected change or a defect. |
| A4 | A network-error call has a completion (the ERR branch of `completion-view.tsx`), so it counts as "with a completion" and is shown. | Network-error calls would be skipped. | no |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The server answers "the newest call with a completion sent from saved request X, under environment E" | `src/core/call-store.ts`, `src/shared/ipc-contract.ts`, `src/server/ipc.ts`, `src/renderer/api.ts`, `src/core/call-store.int.test.ts`, `src/server/ipc.int.test.ts`, `src/server/http.int.test.ts` | lz-tdd | `npm run test:integration` |
| 2 | Opening a saved request shows that call, or "Not sent yet", or why it could not be loaded | `src/renderer/app.tsx`, `src/renderer/request/form-origin.tsx`, `e2e/saved-last-response.spec.ts` (new), `context/foundation/test-strategy.md` | lz-e2e | `npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3`, then the full gates |

### Phase 1 — the newest call of a saved request, from the server

**Changes:**
- `src/core/call-store.ts`: `getLatestCall(savedRequestId, environmentId | undefined, inFlight)`. Sends filtered by
  `savedRequestId` and `inEnvironment(environmentId)` (`:476`), newest first by `sentAt`; the first whose completion
  exists is read with bodies and returned through `toCall`, as `getCall` does. `null` when none. Reads only.
- `src/shared/ipc-contract.ts`: channel `getLatestCall`, input schema `{ savedRequestId: string(min 1), environmentId?:
  string(min 1) }`, result reuses `GetCallResultSchema`; the `PigeonApi` entry.
- `src/server/ipc.ts`: handler as for `getCall` (`:314-338`): validate, refuse when the database is not up, `toDetail`.
- `src/renderer/api.ts`: `getLatestCall: call(channels.getLatestCall)`.
- `src/server/http.int.test.ts`: an entry for the new channel in the all-operations test, which requires an answer for
  every channel (`:320`).

**Verification:**

```
$ npm run test:integration
expected: new cases pass — newest of two calls from X; a newer call from saved request Y ignored; a newer call under
another environment ignored when E is given, included when not; a newer send with no completion skipped; a replay of
X's call counted or not, recorded either way (A1); null for a saved request with no calls; every send and completion
deep-equal afterwards (T1.1); the handler refuses an empty id and answers "Database not running" when down.
Each guard shown red once with it removed (standing rule), the mutation counted first (rule 9).
```

**Done when:** the integration suite passes with the cases above, and `npm run typecheck` is clean.

**Executor:** lz-tdd — a pure read against the real store, specifiable before it exists; T2.3 places filter
correctness at the integration layer.

### Phase 2 — the response area follows the opened saved request

**Changes:**
- `src/renderer/app.tsx` `openSaved`: after the form is set, clear `result`, `pickedFor`, `resultFrom` (the area is
  empty while the answer is pending); call `pigeon.getLatestCall({ savedRequestId, environmentId })` with the environment selected at open;
  drop the answer unless `thisOpen === latestSavedOpen.current`. On a call: `setResult({ ok: true, send, completion })`.
  On `null`: a `savedNotSent` flag shows `NotSentPanel` with saved-request wording. On failure: the form stays open and
  the response area shows "The last response could not be loaded: <message>". `run`, `editCall`, `openTemplate`, New
  and every other form replacement clear the flag and the error. `openSaved` also bumps `originSeq`, so a send in
  flight from the previous form does not land in the panel; the in-flight notice is shown only for a send whose result
  would land. A call loaded by an open does not trigger the scroll-to-response effect.
- `src/renderer/request/form-origin.tsx`: `NotSentPanel` takes the explanation line as a prop; the Edit copy keeps its
  current text; a saved request reads "Send records a new call and shows its response here."
- e2e, all in `e2e/saved-last-response.spec.ts`: (a) save, send, open another request, reopen the first: its response
  status and body show, with the strip, and with a response tall enough to reach below the fold the URL stays in view;
  (b) a saved request never sent shows "Not sent yet", not the previous response; (c) a call under environment A and
  the select on B: "Not sent yet"; on All or A: the call; (d) a slow `getLatestCall` answer arriving after Send is
  pressed does not replace the send's response (T2.10, `stubOperation`); (e) a failed `getLatestCall` opens the form
  and says why; (f) a send in flight from another form when the saved request is opened: when it completes, the panel
  still shows the saved request's call (or "Not sent yet"), the in-flight notice is not shown under it, and History
  lists the completed send.
- Existing scenarios broken by the behaviour change (A3): each one's expectation updated and listed in `progress.md`.
- `context/foundation/test-strategy.md`: T2.9 coverage cell extended with (a), T2.10 with (d) and (f) (standing rule).

**Verification:**

```
$ npx playwright test e2e/saved-last-response.spec.ts --repeat-each=3
expected: 6 scenarios × 3 runs pass; (a)'s viewport check, (b), (c), (d) and (f) each shown red once with the
mechanism removed (scroll skip, the flag, the environment filter, the open token, the originSeq bump), the mutation
counted first (rule 9)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
expected: all clean
```

**Done when:** the new spec passes three times, its guards were shown red, the full gates pass, and the T2.9 and T2.10
rows name the new scenarios ((a) and (d), (f)).

**Executor:** lz-e2e — the risks are UI state and answer order (T2.10), which have no lower test layer.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| A late latest-call answer replaces a fresh send's response, so Replay acts on the wrong call (T2.10) | medium | high | `latestSavedOpen` token, bumped by `run`; scenario (d) shown red without the guard |
| Many existing e2e scenarios assumed the old response stays | medium | low | A3: each failure inspected and recorded |
| A send in flight from the previous form lands under the opened saved request (T2.10) | medium | medium | `originSeq` bump on open (author's choice); scenario (f) |
| Loading the call scrolls the opened form out of view (T2.9) | high without the skip | medium | Scroll effect skipped for an open's call; scenario (a) checks the URL in view |
| The shown call is from another server than the select names | low | medium | Read filtered by the selected environment (author's choice); scenario (c) |

## For the reviewer

- How the scroll skip is keyed: it must skip only the open's call, and still scroll for a Send, a Replay or a pick
  made after the open, including when the strip appears later for those.
- The in-flight notice condition: it now depends on whether the running send's result would land; check it against
  the Edit copy's existing `notSent` rule so the two do not disagree.
- Settled by the plan review: replay from the call view goes through `run` (`src/renderer/app.tsx:1738`); resend from
  results never sets `result` (`:1159`); Edit bumps `latestSavedOpen` (`:552`).
- Out of scope "no reload on environment change": after open, switching environment leaves a call from the previous
  environment on screen, with the strip's "outside" note. Whether that note is enough is the weakest point.

## References

- `src/core/call-store.ts:64` — `getCall`, the read this mirrors; `:476` `inEnvironment`; `:263` `searchCalls` reads all.
- `src/renderer/app.tsx:661` — `openSaved`; `:522` `latestSavedOpen`; `:530` `endPendingEdit`; `:537` `leaveCopy`.
- `src/renderer/app.tsx:919-951` — strip, auth and outside note derived from `result`.
- `src/renderer/response/result-view.tsx` — renders `SendResult`.
- `context/archive/request-header-bar/record.md` — earlier choice: an open keeps the previous response except over an
  Edit copy. This change supersedes it for saved requests, at the author's request (change.md intent).
