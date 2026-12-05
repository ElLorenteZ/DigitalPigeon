---
change_id: body-code-editor
status: draft
produced-by: lz-plan
created: 2026-12-04
updated: 2026-12-04
inputs: [change.md, research.md, spike-editable-monaco.md]
revision: 2 — assumptions A1–A4 settled by `spike-editable-monaco.md`; model EOL set explicitly; e2e text entry by
  size; phases unchanged in number and goal
---

# Plan: Edit the request body in the numbered code editor, with the body type picker on the tab row

## Approach

The form stays the only source of truth for the body. `form.body.text` is held exactly as loaded or typed, and the
editor is a view of it that writes back only on a user edit. The editor's model is created when the form's body is
**replaced** (New, an open, an Edit, a body type switch), never from a keystroke, so typing does not reset the cursor
(`research.md` §"What the code does not say", `MonacoBody` replaces the model on every `text` change,
`src/renderer/app.tsx:3557-3559`). An unchanged resend or save therefore sends the loaded string, whatever Monaco
would have made of it.

Where the model cannot hold the text exactly (`editor-and-formatting/record.md:73`: leading BOM dropped, one
end-of-line type per model), one pure rule maps between the held text and the editor text: a leading BOM is kept
outside the model and put back on write; a body whose line breaks are all CRLF opens a CRLF model and writes CRLF;
any other body opens an LF model, so mixed or lone-CR line endings are written as LF on the first edit, and a note
under the editor says so before it happens (author, this session: "Keep bytes until edited"). The rule decides the
model's EOL and the component sets it with `setEOL`; Monaco's own detection is not used, because it opened
`a\r\nb\nc` as LF and `a\rb` as CRLF (`spike-editable-monaco.md`, surprise 3). The rule is a unit-tested function with
no Monaco import, so the byte contract is checked without a browser.

The Monaco set-up (imports, workers, JSON defaults, theme, `useBodyEditor`, `setModel`) moves from `app.tsx` into
`src/renderer/monaco.ts` with `readOnly` as an option, and the request form's body pieces move into
`src/renderer/request/`. The read-only views keep their behaviour. The body type group moves out of the Body
fieldset onto the tab row, beside the tablist rather than inside it, and keeps its accessible name, `data-type` and
`aria-pressed`, so `bodyTypeButton` and `chooseBodyType` (`e2e/support.ts:338-353`) keep working.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| The model as the source of truth (`model.getValue()` on send and save) | Every Edit or saved request with a BOM or CRLF would send different bytes with no edit made; breaks the unchanged-resend tests (`form-from-call.test.ts:57`, `:62`; `saved-request-store.int.test.ts:77`) and T1.3's "the record is built from the editor model" failure mode (`test-strategy.md:36`). |
| Drop the BOM and unify line endings on the first edit, with a note | Offered this session; the author chose to keep BOM and CRLF-only bodies intact through edits. |
| Keep the text box for bodies with a BOM or CR line endings | Two editors kept in step, and those bodies do not match screen 01. Offered this session; not chosen. |
| A test-only hook that sets or reads the model text | Rejected in `editor-and-formatting/record.md:61` ("a test-only path in production code"); still holds. e2e types short text and dispatches a paste event for long text, and checks what reached the capture server. |
| e2e enters every body with `keyboard.insertText` | Crashes the tab at 100,000 characters and takes 41 s at 70,000 (`spike-editable-monaco.md`); the 2 MiB scenario cannot run. |
| Turn EditContext off (`editContext: false`) to use the textarea input path | Same `insertText` cost and crash in the spike; nothing gained, and it departs from Monaco's default in Chrome. |
| Rely on Monaco's EOL detection | Inconsistent for mixed and lone-CR text (`spike-editable-monaco.md`, surprise 3). |
| Feed `MonacoBody` with the form text (reuse as is) | It replaces the model whenever `text` changes (`app.tsx:3557-3559`): the cursor and undo stack reset on every keystroke. |
| An editable Monarch-only editor without the JSON worker | Rejected in `editor-and-formatting/record.md:57` (a grammar to maintain); the JSON worker and the global `jsonDefaults` already work under the CSP. |

## Out of scope

- Line-ending choice in the editor (a CRLF/LF switch). Not in the design; the rule decides from the loaded text.
- Changing `jsonDefaults` for the request editor: it stays global with completion, hovers, formatting and
  diagnostics off (`app.tsx:92-103`). Turning features on for one editor is a separate decision.
- Paging or windowing a large typed body. The editor holds the whole string, as the textarea does.
- Moving any other component out of `app.tsx` than the Monaco set-up and the request form's body pieces.
- Restyling Form and Multipart editors (M3 slice 3), the URL bar and save bar (slice 2).

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | An editable Monaco 0.57 editor in this renderer, under the production CSP, starts with no `pageerror`, console error or CSP violation. | Phase 3 cannot ship. | yes — **verified** (`spike-editable-monaco.md`: none in any run) |
| A2 | A 2 MiB single-line body can be loaded into or pasted into the editor and edited at its end without the page hanging (`bodies.spec.ts:437-441`). | Phase 3 fails that scenario. | yes — **verified**: load 64 ms, paste 79 ms, typing after under 100 ms. Not tried: over 2 MiB, edits mid-line, undo of the paste |
| A3 | e2e can set the editor's text without a production test hook and without the system clipboard. | Phase 3's port has no way in. | yes — **verified, with a constraint**: `keyboard.insertText` only under about 5,000 characters (crash at 100,000); long text through a paste event dispatched on `.native-edit-context` (2 MiB in 79 ms) |
| A4 | A CRLF model keeps CRLF, including typed line breaks; building a model fires no content-change event. | Phase 2's CRLF rule writes LF; an unchanged body is rewritten. | yes — **verified** for CRLF-only, mixed, BOM and lone-CR bodies opened from saved requests |
| A5 | Today's textarea turns CRLF into LF on the first keystroke in Chrome 157 (`research.md` Unanswered 3). | Only sets the baseline described in the archive record; no phase depends on it. | no — not tried (the spike replaced the textarea first) |
| A6 | `ariaLabel: 'Body text'` makes `getByLabel('Body text')` find the editor. | Specs need a different locator. | no — **verified** (1 match) |
| A7 | Monaco 0.57 in Chrome 157 takes input through EditContext (`.native-edit-context`, option `editContext` default `true`, `node_modules/monaco-editor/esm/vs/editor/common/config/editorOptions.js:3211`). The e2e paste helper depends on that class name. | After a Monaco upgrade or in a browser without EditContext, the helper finds no element and the long-body scenarios fail loudly. | no — the failure is a red test, not a wrong result |
| A8 | React StrictMode's double mount in `npm run dev` does not drop typed text or double-register the content listener. | Text lost in dev only; e2e runs the built app, which has no double mount. | no — not tried in the spike; checked by hand in phase 3 |

No load-bearing assumption is unverified. The spike's "Not tried" list (`spike-editable-monaco.md`) bounds A2: bodies
over 2 MiB in the editable editor and a trusted Cmd+V paste were not run, and nothing in this plan claims them.

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The body type picker sits on the tab row, right-aligned, shown only on the Body tab | `src/renderer/request/request-form.tsx` (new, from `app.tsx:2340-2460`), `src/renderer/app.tsx`, `src/index.css` | lz-build | `npx playwright test e2e/shell.spec.ts e2e/bodies.spec.ts` after `npm run build`; screenshot vs screen 01 |
| 2 | One pure rule maps held body text to editor text and back, keeping a BOM and CRLF-only line endings, and reporting when an edit will change line endings | `src/renderer/request/body-text.ts`, `body-text.test.ts` (new) | lz-tdd | `npx vitest run --project unit src/renderer/request/body-text.test.ts` |
| 3 | The JSON, XML and Text body is typed in an editable, numbered Monaco editor; send, save, Edit and template open behave as with the textarea | `src/renderer/monaco.ts` (new, from `app.tsx:3-12`, `:84-103`, `:3463-3542`), `src/renderer/request/body-editor.tsx` (new, from `app.tsx:1721-1780`), `app.tsx`, `src/index.css`, `e2e/support.ts`, `e2e/bodies.spec.ts`, `e2e/shell.spec.ts`, `e2e/templates.spec.ts` | lz-build | `npm run test:e2e` (full suite, body-safety included) |
| 4 | An unchanged resend from Edit or from a saved request with a BOM and CRLF body sends the stored bytes; typing into it keeps them; a mixed-endings body shows the note and sends the model's line endings after an edit | `e2e/body-editor.spec.ts` (new) | lz-e2e | `npx playwright test e2e/body-editor.spec.ts` |
| 5 | Screen 01's request area matches the design for the body; every gate green; records updated | `context/foundation/test-strategy.md`, `context/foundation/roadmap.md` | lz-build | the five gates in AGENTS.md; screenshot beside screen 01 |

### Phase 1 — The body type picker on the tab row

**Changes:**
- Move `RequestForm` (`app.tsx:2340-2460`) into `src/renderer/request/request-form.tsx`; `app.tsx` imports it.
- Render the body type group (today inside the Body fieldset, `app.tsx:1744-1757`) in a row that holds the tablist on
  the left and the group on the right; the group is shown only while the Body tab is selected (`e2e/shell.spec.ts:120`,
  `:128` expect visible on Body, hidden elsewhere). Keep `role="group"`, `aria-label="Body type"`, `data-type`,
  `aria-pressed` and the pressed-button behaviour (`app.tsx:1742-1743`). Remove the "Body" legend.
- `src/index.css`: tab row as flex with the group pushed right; segment sized as in screen 01 ("Body Type": surface
  fill, radius 7, 11px labels).

**Verification:**
```
$ npm run build && npx playwright test e2e/shell.spec.ts e2e/bodies.spec.ts e2e/multipart.spec.ts
expected: all pass
$ npm run typecheck && npm run lint
expected: no errors
```
Observation: a screenshot of the workspace on the Body tab shows the picker on the tab row, right-aligned.

**Done when:** the specs pass unchanged (no locator edits needed), and the screenshot shows one row for tabs and
picker.

**Executor:** lz-build — markup and CSS moved; the existing e2e journeys are the regression check.

### Phase 2 — The held-text rule

**Changes:** new `src/renderer/request/body-text.ts`, no Monaco import, exporting:
- `toEditor(held)` → `{ text, eol: 'LF' | 'CRLF', bom: boolean, changesOnEdit: null | 'mixed' | 'cr' }`: the text the
  model is created from (BOM removed), the EOL the component sets on the model (CRLF when there is at least one line
  break and every one is CRLF; otherwise LF), and whether an edit will rewrite line endings (`mixed` when CRLF and LF
  both occur, `cr` when a CR is not followed by LF).
- `fromEditor(editorText, opened)` → the string the form holds after an edit: BOM put back when `opened.bom`; line
  breaks written as `opened.eol`.
- Cases, test-first: empty; LF only; CRLF only; mixed CRLF/LF; lone CR; leading BOM with each of those; a BOM not at
  the start (kept as text); `fromEditor(toEditor(x).text, toEditor(x))` equals `x` for BOM, LF-only and CRLF-only
  inputs; for mixed and lone CR, `changesOnEdit` is set.

**Verification:**
```
$ npx vitest run --project unit src/renderer/request/body-text.test.ts
expected: all cases pass; each shown red first with its branch removed (lessons.md "Show each test red")
```

**Done when:** the listed cases pass and the round-trip property holds for the three exact kinds.

**Executor:** lz-tdd — pure function with known inputs; the byte contract is specified before the editor exists.

### Phase 3 — The editable editor replaces the textarea

**Changes:**
- `src/renderer/monaco.ts`: move the imports and worker set-up (`app.tsx:3-12`, `:84-87`), `jsonDefaults`
  (`:92-103`), `useBodyEditor` with a `readOnly` option (default `true`, `:3463-3500`), `setModel` (`:3502-3511`),
  `definePigeonTheme` (`:3513-3542`). Import order kept (comment `app.tsx:3`). Read-only views pass nothing and behave
  as now.
- `src/renderer/request/body-editor.tsx`: `BodyEditor` and `bodyOfType` (`app.tsx:1721-1780`). For JSON, XML and Text,
  an editable editor (`readOnly: false`, line numbers, `ariaLabel: 'Body text'`, language from the body type,
  `plaintext` for Text) replaces the textarea. The model is rebuilt from `toEditor(form.body.text)` only when the body
  is replaced: a new form identity (New, Edit, an open: `app.tsx:552`, `:581`, `:611`, `:665`) or a body type switch.
  The component creates the model, calls `setEOL` with the rule's EOL, then attaches the content listener; the spike
  showed no content-change event from building a model this way. A content change calls `onChange` with
  `fromEditor(model.getValue(), opened)`. When `changesOnEdit` is set, a note under the editor names it.
  Form and Multipart keep their editors.
- The form passes a replacement counter (from `formIdentity`, `app.tsx:495-502`) so the editor can tell a replaced body
  from a typed one.
- Hidden Body panel: the editor lays out when the panel is shown (`automaticLayout`, panel stays mounted,
  `app.tsx:2358`); check for the resize loop recorded in `workspace-shell/record.md:58`.
- `e2e/support.ts`: `fillBody(page, text)` focuses the editor with a locator click on `.view-lines` (a coordinate
  click can land outside the viewport and type nowhere, spike surprise 5), selects all and deletes, then types text
  under 5,000 characters with `keyboard.insertText` and dispatches a paste event on `.native-edit-context` for longer
  text (fragment in `spike-editable-monaco.md` §Code). `expectFormBody(page, text)` reads short bodies with
  `expectBodyText`; long bodies are checked at the capture server after a send.
- Port `e2e/bodies.spec.ts:72`, `:119-128`, `:465`; `e2e/shell.spec.ts:198`, `:207`; `e2e/templates.spec.ts:110`,
  `:216` from `fill`/`toHaveValue` to the helpers. `toBeInViewport` after Edit (`bodies.spec.ts:128`) stays (T2.9).

**Verification:**
```
$ npm run test:e2e
expected: full suite passes; body-safety.spec.ts records no CSP violation and no pageerror
$ npm run test:unit && npm run typecheck && npm run lint
expected: pass
```

**Done when:** the full e2e suite passes with the textarea gone (`grep -n 'textarea' src/renderer` finds none for the
body), and the read-only response views render as before.

**Executor:** lz-build — wiring an existing library and porting existing journeys; the byte contract was fixed test-first
in phase 2.

### Phase 4 — Byte-exact round trips through the editor

**Changes:** new `e2e/body-editor.spec.ts`, against the capture server:
- A JSON call sent with body `'﻿{\r\n  "a": 1\r\n}'`; Edit; Send unchanged → the captured body equals the first
  send's bytes.
- The same, after typing one character before the closing brace → BOM and CRLF kept, the character added.
- The same body saved as a saved request, reopened, sent unchanged → same bytes.
- A body with mixed endings (`'a\r\nb\nc'`) after Edit: the note is shown before typing; unchanged send is
  byte-identical; after one typed character, every line break is LF.
- A lone-CR body (`'a\rb'`): the note is shown; after one typed character, LF.
- An XML body edited and sent (the spike tried JSON and plaintext only), with `pageerror` recorded.
- Body type switch JSON → XML → JSON keeps the text (`bodyOfType`, `app.tsx:1729`).

**Verification:**
```
$ npm run build && npx playwright test e2e/body-editor.spec.ts
expected: all scenarios pass; each shown red once with the phase 2 rule bypassed (model.getValue() written as is)
```

**Done when:** the scenarios pass and their red runs are recorded in `progress.md`.

**Executor:** lz-e2e — the risk is UI state (what the editor writes back) observed at the wire, through a real browser
under the CSP.

### Phase 5 — Alignment check and records

**Changes:** screenshot of the workspace on the Body tab with a JSON body, recorded beside screen 01 for the
author's judgement (M3 exit criterion 1); `test-strategy.md` coverage cells for T1.3 (form-to-wire through the editor:
`e2e/body-editor.spec.ts`) and T3.2 if changed (`lessons.md` "Update a test-strategy row's coverage cell in the change
that adds the coverage"); roadmap slice 1 status.

**Verification:**
```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
expected: all pass; send.int.test.ts T1.2/T1.3 cases unchanged
```

**Done when:** all five gates pass and the screenshot is in the change folder.

**Executor:** lz-build — checks and records.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| Editable Monaco brings lazy contributions that throw "UNKNOWN service" like `jsonMode` did | low (none in the spike, JSON and plaintext only) | page errors | `body-safety.spec.ts` records `pageerror`; phase 4 adds an XML body, which the spike did not try |
| A body far over 2 MiB (up to the 16 MB T1.5 range) typed or pasted into the editor is slow or exhausts memory | unknown (not tried) | the form stalls for that body | Not claimed by this plan; the existing 2 MiB scenario is the bound. Recorded for review |
| Long-body e2e helper depends on Monaco's `.native-edit-context` class | medium on a Monaco upgrade | long-body scenarios fail | A7: the failure is a red test; the helper names the class in one place |
| The model is rebuilt on a re-render that is not a replacement (StrictMode double mount, tab switch) and drops typed text | medium | typed text lost | Replacement counter, not text equality, triggers a rebuild; `shell.spec.ts:198-207` (text survives a tab switch) |
| Resize loop between the editor and the main pane (`workspace-shell/record.md:58`) | low | jitter, CPU | Fixed editor height as `.body-editor` (`index.css:152-154`); checked in phase 3 |
| An edit event from the component's own model rebuild writes back a normalised text | medium | an unchanged resend sends different bytes | Phase 4's first scenario; red run with the guard removed |

## For the reviewer

- The weakest link is now the e2e entry path for long bodies: a synthetic paste event (untrusted) stands in for a
  user's Cmd+V, which the spike could not run without overwriting the system clipboard. The app code does not
  distinguish the two, but no test runs the trusted path.
- Mixed and lone-CR bodies become LF on the first edit. The author's answer said these "change on the first edit"
  without naming the result; LF is this plan's choice (the textarea's behaviour per HTML, and Monaco's result for the
  spike's mixed body). Confirm or change it.
- Bodies over 2 MiB in the editable editor were not measured. The textarea accepted them; the plan neither claims nor
  guards them.
- Phase 3 is the largest phase (set-up move, editor, spec port). It is one phase because the textarea cannot be
  removed without the spec port, and the port cannot be checked without the editor. Check whether the Monaco set-up
  move should be its own phase.
- The rule in phase 2 decides "CRLF-only" by every line break being CRLF. A body with CRLF lines and no trailing
  newline is CRLF-only; a body with no line break is LF. Check that these defaults match "Keep bytes until edited".

## References

- `research.md` — every `file:line` above unless noted.
- `spike-editable-monaco.md` — A1–A4, A6 verified; input timings; EOL table; paste and focus fragments; Not tried list.
- `src/renderer/app.tsx:3557-3559` — `MonacoBody` rebuilds the model on every text change.
- `src/core/form-from-call.ts:28-30` — Edit keeps a BOM.
- `src/core/saved-request-store.int.test.ts:77` — saved requests keep BOM and CRLF.
- `context/archive/editor-and-formatting/record.md:57-73` — rejected alternatives and Monaco's normalisation.
- `context/archive/workspace-shell/record.md:58`, `:63` — resize loop; role queries skip hidden panels.
- `context/foundation/lessons.md:32-53`, `:253-261` — spike "Not tried" rule; `pageerror` with `console`.
- `context/foundation/test-strategy.md:36`, `:65` — T1.3, T3.2.
- Author, 2026-12-04, this session: "Keep bytes until edited".
