---
change_id: saved-last-response-fixes
title: Fix the open code-review findings of saved-last-response
status: closed
ticket: null
created: 2026-12-12
updated: 2026-12-13
closed: 2026-12-13
produced-by: lz-change
---

## Intent

`/lz-change saved-last-response-fixes`, scope chosen by the author (2026-12-12) from the open `/code-review` findings
of `saved-last-response`: "Core 4 (Recommended), Index + DB-down, Robustness nits, Env reload + deleted call" — all
ten findings.

## Boundary

**This change covers** (numbering from `context/archive/saved-last-response/raw/review.md` F4):
1. Reopening a saved request while its own Send is in flight shows that Send's response when it completes.
2. After an open over another form's running send, Send/Cancel does not act on the other form's request without the
   screen saying so.
3. A change of environment after an open reloads the shown call for the saved request (was out of scope in
   `saved-last-response`; now in, by the author's choice).
4. New and opening a template clear a last response loaded by an open.
5. Save as new clears a last response loaded for the request it was copied from.
6. An index on `savedRequestId` (with `sentAt`) for `getLatestCall`.
7. With the database down, an open does not show a load error beside the system notice.
8. The in-flight notice condition is held in state, not compared from refs during render.
9. An unreadable newest call does not hide older readable calls, or says that a newer call could not be read.
10. Deleting the call shown as the result clears it (pre-existing, from `delete-with-undo`).

**Explicitly not in this change:**
- Last responses for imported templates (Templates tab): no recorded link from a call to a template.
- Changes to the responses strip, History or the call view beyond what item 10 needs.
- Persisting the picked response across opens.
- Any new code-review finding outside these ten: a new finding found while fixing these is recorded and triaged, not
  silently added.

## Notes

- Follow-up of `saved-last-response` (PR #32, archived at `context/archive/saved-last-response/`).
- Item 10 predates `saved-last-response`: its result view never cleared a deleted `result`; the change made it
  reachable from an open.
- Outcome (2026-12-13): shipped in PR #33 (merge `1fc14d6`). All ten findings fixed, plus three further
  `/code-review` rounds (review F5–F8, plan Phases 5–8); F7 items 2–4 and F8 items 1, 4 accepted by the author; no
  review pass after Phase 8, by the author's choice.
