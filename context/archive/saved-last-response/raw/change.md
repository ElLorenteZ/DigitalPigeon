---
change_id: saved-last-response
title: Opening a saved request shows the latest call sent from it
status: closed
ticket: null
created: 2026-12-12
updated: 2026-12-12
closed: 2026-12-12
produced-by: lz-change
---

## Intent

When I click on saved request on the left I want to see last request submitted by this template - similar like in typical http editors.

## Boundary

**This change covers:**
- Opening a saved request from the Saved sidebar loads its form, as now, and shows the newest recorded call sent
  from that saved request in the workspace response area.
- A saved request with no recorded call shows no previous response, rather than the response left from whatever
  the form held before.
- The case where the latest call cannot be loaded (database down, call deleted or unreadable): the form still
  opens and the response area says what happened.

**Explicitly not in this change:**
- Imported templates (Templates tab). Calls record a `savedRequestId` (`src/shared/ipc-contract.ts:106`) but no
  template id, so "this template" is read as the saved request. Templates would need a new recorded link: a
  separate change.
- Changes to History, search or the call view.
- Remembering which response was picked in the strip across opens.
- Calls sent from an Edit copy or from an unsaved form before it was saved: they carry no `savedRequestId` and are
  not attributed to the saved request.

## Notes

- Calls already record the saved request they came from (`SendInputSchema.savedRequestId`), and the History
  search can filter by `savedRequestIds` (`src/shared/ipc-contract.ts:415`).
- The workspace response area renders a `SendResult` (`{ ok, send, completion }`), the same shape a stored call has
  (`CallDetailSchema`), via `ResultView` (`src/renderer/response/result-view.tsx`).
- Current behaviour: `openSaved` (`src/renderer/app.tsx:661`) keeps the previous response unless the form was an
  Edit copy (`leaveCopy`).
- Outcome (2026-12-12): shipped in PR #32 (merge `d7bf4f6`). Opening a saved request shows its newest call under the
  selected environment, "Not sent yet", or why it could not be loaded. `/code-review` findings left open at the author's
  request (`review.md` F4); a follow-up change is the place for items 1, 2, 4–7.
