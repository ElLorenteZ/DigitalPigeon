---
change_id: saved-last-response-fixes
title: Fix the open code-review findings of saved-last-response
produced-by: lz-archive
archived: 2026-12-13
change-opened: 2026-12-12
ticket: null
verdict: merge-with-fixes (lz-review), fixes done; last fixes (Phase 8) not re-reviewed, by the author's choice
outcome: shipped
milestone: none (follow-up of saved-last-response)
branch: saved-last-response-fixes (PR #33, merge 1fc14d6)
raw: raw/
---

# Fix the open code-review findings of saved-last-response

## 1. What was built

The response area of an opened saved request now holds up under concurrency: whatever was sent, replayed, opened,
deleted or switched, it shows the opened request's own last call, a running send that belongs there, "Not sent yet",
or a load error.

- **Running sends.** One send at a time stays the model. Each run carries an owner from its caller (Send: the form's
  link; call-view Replay: the replayed call's `savedRequestId`). `belongsHere(run, link, originSeq)`: the run shows
  while nothing replaced the form since it started (open, New, template, Edit, Save as new bump `originSeq`), or
  while the form is linked to the run's saved request. Otherwise it is named: "GET /x is still sending. Cancel
  stops it…" (`other-send`).
- **One load path.** `loadLastCall(savedRequestId, environmentId)` serves opens; `reloadLastCall` serves environment
  changes (an effect on `environmentId`, so a fallback after the chosen environment is deleted reloads too), completed
  deletes and the database coming up. While the form's own run is going a reload waits for it (`reloadAfterRun`,
  keyed by request id).
- **Store.** `getLatestCall` creates and uses a `{ savedRequestId, sentAt }` index, skips held (undo-window) ids
  (`excludeIds`), and passes over at most 20 unreadable calls.
- New, template and Save as new drop a response an open loaded; Save as new loads the new request's "Not sent yet".

**Differs from the plan:** planned as 4 phases for the 10 findings of `saved-last-response`. Four more phases followed
four further `/code-review` passes (review F5–F8, 25 findings). The plan's first rule — the owner decides, from
`formLink` — was wrong twice: a Replay's owner is the replayed call (plan review), and an owner-only rule stopped a
call-view Replay from ever showing (F7, a regression from F5's fix). The shipped rule is "origin unchanged, or linked
to the owner".

## 2. Why this approach

The defects shared one cause: whether a result belonged on screen was decided by a monotonic counter (`originSeq`),
which forgets who the run was for once anything else bumps it. Recording the owner at run start, from the caller that
knows it, makes "does this response belong here" decidable after any number of opens. Keeping the counter as the
first clause preserves every case that already worked (Edit copies, unlinked forms, replays from the call view).

A single load function with one set of guards (later load wins; form replaced; run started or landed) replaced
per-trigger code, so each new trigger (environment, delete, database up) inherits the same race handling.

## 3. What was rejected

- **Several sends in flight at once** (author). `run`, Cancel, the in-flight notice and `inFlightId` all assume one.
- **Hiding Cancel when the running send is not this form's.** The send would be uncancellable from the screen that
  shows it; the author chose to name it.
- **Reload on environment change only until a Send** (author: "Whenever B is linked").
- **Reload on `followDetected`'s automatic move.** It would reload the call just received; only the sending form's
  move is skipped (F6 showed another form's move must still reload).
- **Owner from `formLink` for every run.** Wrong for call-view Replays (plan review).
- **Owner-only landing** (Phase 5). Broke call-view Replays under a linked form (F7); the origin clause came back.
- **Leave the area empty after the database comes up** (author: "Reload when up").
- **"A newer call could not be read" message beside an older call.** A second message type for a corrupted record;
  History already lists the unreadable row.
- **An aggregation (`$lookup`) instead of the per-send loop.** The index removes the scan; no measured gain.
- **Capping calls with no completion.** One indexed lookup each; a cap would turn a long run of interrupted calls into
  a false "Not sent yet".

## 4. Surprises

- Five `/code-review` passes. Each round's fixes produced the next round's findings, in the same few hundred lines of
  `app.tsx`; the state machine (running owner, origin, link, load counters, put-off reload) has more interleavings
  than scenarios cover. The author stopped the loop after F8.
- Holding a send's *answer* is not "a send in flight": the server has recorded it, so the open loads it. Scenarios
  hold the request before it reaches the server (`holdBeforeServer`), and must settle before unrouting, or the late
  answer fails with "Route is already handled".
- Several first red runs were invalid: one passed without the fix (two deletes completing close together), one
  failed on the harness, one mutation matched nothing (formatter reflow), one removed more than the guard. Each was
  redone (rule 9).
- `ensureIndexes` runs only on writes; a read-only path never created its index until F8.
- One 3× run in Phase 4 failed three times and its filtered output was not kept; not reproduced in 165+ later runs.

## 5. What still stands

- Load-bearing (`src/renderer/app.tsx`): `belongsHere`, `bumpOrigin` call sites, `formLinkRef` written at once
  wherever the link changes, `loadLastCall` guards, `reloadLastCall`/`reloadAfterRun`, the `environmentId` effect with
  `autoMove`. `e2e/saved-last-response.spec.ts` (a)–(aa) — 27 scenarios — each goes red without its guard.
- Accepted, open: Undo does not reload the shown call (an excluded call stays excluded until reopened); a put-off
  reload replaces a just-landed response with a quiet copy (flicker, `resultFrom` lost); a deleted call stays while
  its reload waits; a completed delete on an unlinked form leaves `resultFrom`/`quietResult` stale.
- Not re-reviewed: Phase 8 (index on read, database-up skip during the form's own run).
- If the wrong response shows: check `belongsHere`'s inputs first (the run's owner and origin, `formLinkRef`), then
  whether the path that changed the form calls `bumpOrigin`.
