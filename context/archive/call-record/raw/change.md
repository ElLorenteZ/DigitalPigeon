---
change_id: call-record
title: Restyle the call record as screen 02 — action row, chips, other responses, stacked response
status: closed
ticket: null
created: 2026-12-09
updated: 2026-12-09
closed: 2026-12-09
produced-by: lz-change
---

## Intent

"Continue with implementation of roadmap. For this session don't ask me for permissions. Beginning with current PR,
merge directly to master until the roadmap is completed" (author, 2026-12-09). The next roadmap item is M3 slice 5 of
`context/foundation/roadmap.md`:

> Call record — Screen 02's action row, chip row, other responses and stacked response column; one way back
> (breadcrumb) (Screen 02)

## Boundary

**This change covers:**
- The call record's action row: Delete / Copy as curl / Edit & resend / Resend exactly, with icons (screen 02).
- The chip row: status, state, duration, sent time, environment, auth.
- The other responses row, with the auth shown through `authKey` (carried from `response-panel` code review).
- The response column stacking headers then body, as screen 02 draws.
- One way back: the breadcrumb; "Back to the request" removed (roadmap decision for slice 5).
- The call record's components moved out of `src/renderer/app.tsx` into `src/renderer/` (M3 exit criterion 6).
- e2e specs that locate the call record's controls, ported inside this change.

**Explicitly not in this change:**
- The workspace response panel — slice 4, done (`response-panel`).
- The environment pill, menu and dialog — slice 6.
- History and Saved sidebars, including History group names that use `authLabel` — slice 7.
- The search results table — slice 8.
- Network-error (ERR) response states — slice 10.
- Any change in `src/core/`, `src/server/` or `src/shared/`: what is recorded, replayed and exported does not change.
- Behaviour screen 02 draws that the app does not have: recorded as a decision in the plan, not built.

## Notes

- Author instruction for this session (2026-12-09): no questions; merge each slice to `main` once its gates pass.
  Decisions the roadmap leaves to the author are taken by the agent, following the design (memory: the design is the
  final state), and recorded in the plan as agent decisions.
- Roadmap decision for slice 5 taken under that instruction: the breadcrumb replaces "Back to the request".
- Prior art: `context/archive/response-panel/record.md` (shared `CompletionView`, `RequestAsSent`, `authKey`).
- Branch: `call-record`.
- Outcome (2026-12-09): shipped — 5 phases done, 3 code review passes, lz-review merge; merged to main with this branch.
