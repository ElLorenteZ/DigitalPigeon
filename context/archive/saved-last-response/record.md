---
change_id: saved-last-response
title: Opening a saved request shows the latest call sent from it
produced-by: lz-archive
archived: 2026-12-12
change-opened: 2026-12-12
ticket: null
verdict: merge-with-fixes (lz-review); merged with /code-review findings open at the author's request
outcome: shipped
milestone: none (author request outside the roadmap)
branch: saved-last-response (PR #32, merge d7bf4f6)
raw: raw/
---

# Opening a saved request shows the latest call sent from it

## 1. What was built

Clicking a saved request in the Saved sidebar loads its form, as before, and now fills the response area with the
newest call sent from that saved request under the environment selected at the open (All: any environment). With no
such call the area shows "Not sent yet" with a saved-request line; when the read fails it shows "The last response
could not be loaded: …". Before, the area kept whatever response the previous form had.

- Server: `getLatestCall({ savedRequestId, environmentId? })` (`src/core/call-store.ts`, `src/server/ipc.ts`), answered
  as a `GetCallResult`. Newest by `sentAt`, skipping sends with no completion; a network-error completion counts.
- Renderer: `openSaved` puts the call into `result` as `{ ok, send, completion }`; the strip, Recorded chip and
  "Request as sent" follow from `result` unchanged.
- An open bumps `originSeq`, as Edit does: a Send in flight from the previous form is recorded in History only, and its
  in-flight notice is hidden under the opened request.

**Differs from the plan:**
- The open's answer is dropped when the form was replaced (`formIdentity`) or a Send/Replay started (`runCount`), not
  by `latestSavedOpen`, which typing also bumps: typing right after an open keeps the last response.
- An unreadable latest call, or one with no completion, shows the load error, not "Not sent yet".
- The in-flight notice condition is `runOrigin === originSeq` (refs), next to the Edit copy's `notSent`.
- Scenario (a) runs in an 1100×500 window (see Surprises).

## 2. Why this approach

A stored call already has the shape of a send's outcome (`SendResultSchema` and `CallDetailSchema` share
`SendDocSchema` / `CompletionDocSchema`), so the response panel needed no new rendering: one source, `result`. The
read is a narrow server operation because History is the record and AGENTS.md keeps storage in the server; it is
correct after a reload, after a replay (replays keep `savedRequestId`, `src/core/send.ts:283-289`) and for calls sent
from another tab.

The author chose (2026-12-12): the newest call under the selected environment, matching the responses strip, so a
switch of environment does not present another server's answer as current; "Not sent yet" for none; and an open
drops a Send in flight from the previous form ("Keep B's last call").

## 3. What was rejected

- **`searchCalls` with `savedRequestIds: [id]`, then `getCall`.** It loads every call in History into memory and
  computes six facets on each open, returns no bodies (a second round trip), and its first hit may have no completion.
- **`listCalls` with a `savedRequestId` filter.** Couples the History sidebar's query and mark to this feature and
  returns a page, not one call with its body.
- **Remembering the last `SendResult` per saved request in the renderer.** Lost on reload, blind to replays and other
  tabs.
- **Newest call from any environment** (author). The shown call could come from another server than the pill names.
- **An empty area when no call exists** (author). "Not sent yet" was reused instead.
- **Letting the previous form's in-flight Send land under the opened request** (author; today's behaviour before).
- **Reloading on an environment change after the open.** Out of scope; Send or reopening picks again.
- **An index on `savedRequestId`.** Out of scope at single-user volumes (T3.5); /code-review item 6 questions it.

## 4. Surprises

- The scroll guard's first red run passed: at 1100×800 the response panel of a short form ends at about 704 px, so
  `scrollIntoView({ block: 'nearest' })` never moved anything, with or without the guard. The check only means
  something in a shorter window (500 px), where removing the guard puts the URL out of view.
- The plan review found two gaps a straight reading of the plan missed: the existing scroll-to-response effect would
  pull the opened form out of view (T2.9), and `run`'s `land` would put a previous form's response under the opened
  request (T2.10).
- `latestSavedOpen` was the obvious guard and the wrong one: `changeForm` bumps it, so typing would cancel the load.
- No existing e2e scenario depended on an open keeping the previous response (A3): all 185 passed unchanged.

## 5. What still stands

- Load-bearing: `openSaved` in `src/renderer/app.tsx` — the `originSeq` bump, the `formIdentity`/`runCount` check
  after `getLatestCall`, and `quietResult` in the scroll effect. Scenarios (a)–(f) in
  `e2e/saved-last-response.spec.ts` each go red without their guard.
- Open /code-review findings (`raw/review.md` F4), merged without fixes at the author's request:
  1. reopening a saved request while its own Send runs drops that Send's response (the bump drops it; the read skips
     the uncompleted send);
  2. after an open over another form's send, Send stays Cancel and Cancel aborts the other form's request;
  4. New and opening a template keep a loaded last response on screen; 5. Save as new keeps the original's response;
  6. no `savedRequestId` index — a never-sent request walks every send;
  7. database down: a load error beside the system notice;
  8. the in-flight notice compares refs during render; 9. an unreadable newest call hides older readable ones;
  10. (pre-existing) a deleted call shown as the result stays.
- First places to check if a wrong response shows after an open: the `originSeq` bump and `runOrigin`, then
  `endSavedShow` call sites (`run`, `editCall`, `openTemplate`, `newForm`, `openSaved`).
- `test-strategy.md`: T2.3 (`getLatestCall` tests), T2.9 (a), T2.10 (d), (f).
