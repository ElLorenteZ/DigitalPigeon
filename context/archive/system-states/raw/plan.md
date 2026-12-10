---
change_id: system-states
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
inputs: [change.md, design screens 03 and 11 (Pencil, read 2026-12-09), code read 2026-12-09]
---

# Plan: System states sweep

Written during the build; recorded as drift.

## Approach

One `StateNotice` component (icon, lead, explanation; `.form-notice` styles with warn and err tones) carries screen
03 and 11's cards. `SystemNotice` above the response names an unreachable server, a database down or not configured.
`InFlightNotice` shows the wait time and that History holds the call. The not-recorded result, the import dialog's
parse error, the empty search result and the folder-name refusal take their cards' wording. The curl line and the
paged-body line use screen 03's words. The ERR branch of `CompletionView` draws the Recorded chip and a Request as
sent tab in the workspace.

Every card of screens 03 and 11 maps to an e2e scenario (table in `progress.md`), which is M3's exit criterion 2.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Restyle the status bar into the cards | The status bar is one line on every screen; the cards sit where the state matters. |
| Toasts for the system states | Screens 03 and 11 draw them in place, under the request bar or in the dialog. |

## Phases

| # | Goal | Executor | Verified by |
|---|---|---|---|
| 1 | `StateNotice` and every card applied; ERR record | lz-e2e | assertions in the specs that reach each state, two new scenarios, one red run per card |
| 2 | Gates; card → scenario map | lz-build | unit, integration, e2e; byte search |
