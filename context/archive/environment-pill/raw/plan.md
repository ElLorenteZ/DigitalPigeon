---
change_id: environment-pill
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
revision: 1 — after lz-plan-review (inline, same session), 2026-12-09
inputs: [change.md, design screens 01/08/09/11 (Pencil, read 2026-12-09), code read 2026-12-09]
---

# Plan: Environment pill and menu, and the environments dialog

## Approach

Move first: `EnvironmentsEditor` (`app.tsx:2068-2185`) goes to `src/renderer/environment/environments-dialog.tsx`
unchanged. Then two restyles, each with its spec ports:

1. **Pill and menu.** `EnvironmentMenu` replaces the `<select aria-label="Environment">` (`app.tsx:1274-1290`) and
   the "Environments" toggle. The pill is a `<button aria-haspopup="listbox" aria-expanded>` named
   "Environment: <name>" (or "Environment: All environments"), with `data-environment-id` holding the selected id. The
   menu is a `role="listbox"` labelled "Environments" with one `role="option"` per choice (`aria-selected`), named
   "All environments" or "<name> — <base>" (the old option labels, so specs keep their names), then a "Manage
   environments…" button and the hint. Escape and a click outside close it; arrow keys move between options; Enter
   or a click chooses. `chooseEnvironment` and `setDetected(null)` are called exactly as the select's `onChange` did.
2. **Dialog.** "Manage environments…" opens a `role="dialog" aria-modal="true"` named "Environments" over an
   overlay, replacing `.environments-panel` (`app.tsx:1309-1321`). The editor gets screen 08's layout. Accessible
   names of the inputs and of Save / Delete stay (`Environment name 1`, `Save environment 1`, …). Save is shown only
   for a row with an unsaved draft. The new row's button reads "Add" (port: 10 uses of "Add environment"). Footer:
   "Unsaved: <name>'s base address" / "… name" / "… name and base address" per draft, and Close; × and Escape close.

`e2e/support.ts` gets `environmentPill`, `chooseEnvironment(page, label)` (closes the dialog if open, opens the menu,
clicks the option), `environmentOptions(page)`, and `openEnvironments` opens the dialog through the menu;
`closeEnvironments` closes it.

Agent decisions (author's session instruction, following the design):
- D1 — Dot colours: screen 09 gives each environment its own colour. No colour is stored; the dot takes one of five
  palette colours (violet, warn, err, info, ok) by a hash of the name, so a name keeps its colour.
- D2 — "All" becomes "All environments" (screen 09). Specs ported.
- D3 — The menu is a listbox, not `role="menu"`: it chooses one value, and the existing specs read a checked option.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Keep the native `<select>` styled as a pill | A select cannot show the two-line option, the check, "Manage environments…" or the hint of screen 09. |
| Keep the editor as an inline panel, restyled | Screen 08 draws a modal dialog; the inline panel pushes the workspace down (roadmap order rationale). |
| `role="menu"` with `menuitemradio` | Specs and the History scope read "the selected choice"; a listbox states that directly. |

## Out of scope

- Detected notice (done, slice 2). Environment storage, matching, sending. History / Saved / search.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | Every spec use of the select and panel is in the 8 files grep found (`environment-history`, `environments`, `request-header`, `saved-requests`, `server-unreachable`, `shell`, `templates`, `support`). | A spec breaks unported. | no — full suite each phase. |
| A2 | No spec interacts with the workspace while the panel is open. | With a modal dialog, clicks behind it are intercepted; those specs close the dialog first. | no — failures show where; `closeEnvironments` added. |

## Phases

| # | Goal | Executor | Verified by |
|---|---|---|---|
| 1 | `EnvironmentsEditor` in `src/renderer/environment/` | lz-build | typecheck, lint, unit, full e2e, no spec in the diff |
| 2 | Pill and menu replace the select and toggle | lz-e2e | ported specs; new scenario: keyboard choice (arrows + Enter) and Escape; the pill shows name and base; red with the choice not saved |
| 3 | Dialog replaces the panel | lz-e2e | ported `environments.spec.ts`; new scenario: Save shown only for an edited row, footer names the unsaved change, Escape closes; red with Save always shown |
| 4 | Screens 08 and 09 beside the app; gates | lz-build | screenshots + design exports; unit, integration, e2e; byte search; test-strategy cells |

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A custom listbox loses keyboard use the select had | medium | medium | Phase 2 scenario drives it by keyboard |
| Modal dialog blocks specs that typed in the workspace with the panel open | high | low | `closeEnvironments`; ported per failure |
| The choice saves twice or out of order | low | high | `chooseEnvironment` unchanged; `environments.spec.ts:297` (two quick choices) keeps running |

## For the reviewer

**Revision 1:** plan review (inline) found A2 unstated (modal dialog intercepts clicks) and no keyboard path for the
custom listbox; both added (A2, Phase 2 scenario).
