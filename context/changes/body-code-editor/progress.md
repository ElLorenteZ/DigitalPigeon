---
change_id: body-code-editor
produced-by: lz-build
plan: plan.md
updated: 2026-12-04
---

# Progress: Edit the request body in the numbered code editor, with the body type picker on the tab row

## Phase 1 — The body type picker sits on the tab row, right-aligned, shown only on the Body tab

- **Executor:** lz-tdd → routed to lz-build
- **Status:** in-progress

**Routed:** markup and CSS moved, with the existing e2e journeys as the regression check; no behaviour can be
specified first by a unit test. Run `/lz-build body-code-editor` to execute it. Carry from plan review: keep the group
rendered and hide it with `hidden` or CSS (`e2e/multipart-edit-failures.spec.ts:172` reads it while the form is hidden
behind an opened call), and add that spec to the phase's verification.

## Phase 2 — One pure rule maps held body text to editor text and back, keeping a BOM and CRLF-only line endings, and reporting when an edit will change line endings

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-04
- **Finished:** 2026-12-04

**Changed**
- `src/renderer/request/body-text.test.ts` — new: 13 `toEditor` cases (empty, no line break, LF, CRLF with and
  without a trailing break, mixed, lone CR, lone CR beside CRLF, leading BOM alone and with CRLF and mixed, a BOM not
  at the start, only a BOM); 5 `fromEditor` cases (BOM put back, CRLF written whatever the editor reports, LF body,
  mixed → LF, lone CR → LF); 6 round trips (LF, CRLF, no break, BOM, BOM + CRLF, empty).
- `src/renderer/request/body-text.ts` — new: `OpenedBody`, `toEditor(held)`, `fromEditor(editorText, opened)`. No
  Monaco import.

**Red (written first, against a compiling stub returning the held text unchanged)**

```
$ npx vitest run --project unit src/renderer/request/body-text.test.ts
× CRLF only · × CRLF only, trailing · × mixed CRLF and LF · × lone CR · × lone CR beside CRLF · × leading BOM
× leading BOM, CRLF · × leading BOM, mixed · × only a BOM · × puts a leading BOM back
× writes line breaks as CRLF for a CRLF body, whatever the editor reports · × writes line breaks as LF for an LF body
× writes a lone-CR body as LF once edited
e.g. toEditor > CRLF only: - "eol": "CRLF" + "eol": "LF"
     toEditor > lone CR:   - "changesOnEdit": "cr" + "changesOnEdit": null
     toEditor > leading BOM: - "bom": true, "text": "abc" + "bom": false, "text": "﻿abc"
13 failed | 11 passed
```

All 13 failed on their assertions. The 11 that passed against the stub (identity cases) are covered by the mutation
runs below.

**Mechanism runs (each mechanism removed, file restored after; `lessons.md` "Show each test red")**

| Mechanism removed | Failing tests |
|---|---|
| BOM put back in `fromEditor` | puts a leading BOM back; round-trips leading BOM; round-trips leading BOM, CRLF |
| BOM stripped in `toEditor` (`bom = false`) | leading BOM; leading BOM, CRLF; leading BOM, mixed; only a BOM; puts a leading BOM back |
| CRLF detection (`eol = 'LF'` always) | CRLF only; CRLF only, trailing; leading BOM, CRLF; writes … CRLF …; round-trips CRLF only; round-trips leading BOM, CRLF |
| Line-break rewrite in `fromEditor` (regex matching nothing) | writes … CRLF …; writes … LF for an LF body; writes a lone-CR body as LF |
| `mixed` report | mixed CRLF and LF; leading BOM, mixed |
| Lone-CR detection (`cr = false`) | lone CR; lone CR beside CRLF |
| Lone CR excluded from CRLF (`lf === 0` only) | lone CR beside CRLF |

The first attempt at the line-break mutation was a syntax error ("no tests" ran) and is not counted; it was redone as
above.

**Verification**

```
$ npx vitest run --project unit src/renderer/request/body-text.test.ts
 Test Files  1 passed (1)
      Tests  24 passed (24)
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
```

PASS — the rule keeps a leading BOM and CRLF-only line breaks through `toEditor` → `fromEditor`, writes mixed and
lone-CR bodies as LF, and reports both; each mechanism has a test that fails without it.

**Drift:** decision — the plan did not say whether a lone CR beside CRLF is `cr` or `mixed` → `cr` takes precedence
(any CR not followed by LF), because a lone CR is the case Monaco's detection handled inconsistently
(`spike-editable-monaco.md`, surprise 3). Also: both new files were first written with a literal, invisible U+FEFF
character where `'﻿'` was intended (the source file never went through `oxfmt`, so the formatter was not the
cause). Both now hold the escape (`grep -c $'\xef\xbb\xbf' src/renderer/request/*.ts` → 0 and 0), and
`oxfmt --check` accepts it. The mutation runs above ran on the literal; the character's value is the same.

## Phase 1 — The body type picker sits on the tab row, right-aligned, shown only on the Body tab

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-04
- **Finished:** 2026-12-04

**Changed**
- `src/renderer/app.tsx` — new `BodyTypePicker` (the `role="group"`, `aria-label="Body type"` buttons with
  `data-type` and `aria-pressed`, unchanged); `RequestForm` renders it in a new `.tab-row` beside the tablist, with
  `hidden` when the Body tab is not selected, so it stays in the DOM. `BodyEditor` no longer renders the group or the
  "Body" legend; its fieldset carries `aria-label="Body"` instead.
- `src/index.css` — `.tab-row` (flex, bottom border, the tablist's own border and margins removed inside it),
  `.body-type` (pushed right, 11px buttons, `display: none` when `hidden`).
- `context/changes/body-code-editor/shot-phase1-body.png`, `shot-phase1-headers.png` — screenshots at 1440×900.

**Verification**

```
$ npm run build && npx playwright test e2e/shell.spec.ts e2e/bodies.spec.ts e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts
✓ built in 413ms
  28 passed (21.1s)
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
```

Observation: `shot-phase1-body.png` shows Query / Headers / Body on the left and None · JSON · XML · Text · Form ·
Multipart on the right of the same row; `shot-phase1-headers.png` shows the row with the picker hidden on Headers.

PASS — the picker is on the tab row and hidden on other tabs, with no spec locator changed
(`shell.spec.ts:120`, `:128` visible/hidden; `multipart-edit-failures.spec.ts:172` reads it while the form is hidden).

**Drift:** decision — the plan moved `RequestForm` into `src/renderer/request/request-form.tsx` in this phase →
it stays in `app.tsx` until phase 3, because it renders `BodyEditor`, `RowsEditor` and `PartsEditor`, which stay in
`app.tsx` until then; moving it alone makes `app.tsx` and the new file import each other. Phase 3 moves the form and
its editors together. Also: `multipart-edit-failures.spec.ts` added to the verification command (plan review).

## Phase 3 — The JSON, XML and Text body is typed in an editable, numbered Monaco editor; send, save, Edit and template open behave as with the textarea

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-04
- **Finished:** 2026-12-04

**Changed**
- `src/renderer/monaco.ts` — new: the Monaco imports in their original order, `MonacoEnvironment.getWorker`,
  `jsonDefaults`, `useBodyEditor` (new options `readOnly`, default `true`, and `ariaLabel`), `setModel`,
  `definePigeonTheme`; moved verbatim from `app.tsx`. Read-only callers pass no options.
- `src/renderer/request/body-text-editor.tsx` — new `BodyTextEditor`: an editable editor (`ariaLabel: 'Body text'`)
  whose model is built from `toEditor(text)` when `replaced` or the language changes, with `setEOL` from the rule and
  the content listener attached after it; a content change writes `fromEditor(model.getValue(), opened)` to the form.
  Shows `data-testid="body-line-break-note"` when `changesOnEdit` is set.
- `src/renderer/app.tsx` — imports from `./monaco`; `BodyEditor` renders `BodyTextEditor` in place of the textarea;
  `replaced` passed `App` → `RequestForm` → `BodyEditor` as `formIdentity.current`.
- `src/index.css` — `.request-body-editor` (11rem, fixed height), the line-break note.
- `e2e/support.ts` — `requestBodyEditor`, `fillBody` (locator click on `.view-lines`, select all, delete;
  `keyboard.insertText` under 5,000 characters, a paste event on `.native-edit-context` above), `expectFormBody`
  (drawn lines, string or RegExp).
- `e2e/bodies.spec.ts`, `e2e/shell.spec.ts`, `e2e/templates.spec.ts` — the seven `getByLabel('Body text')`
  `fill`/`toHaveValue` uses ported to the helpers; Edit's `toBeInViewport` now on the editor container.

**Verification**

```
$ npm run build && npx playwright test e2e/shell.spec.ts e2e/bodies.spec.ts e2e/templates.spec.ts e2e/body-safety.spec.ts e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts
  37 passed (26.5s)
$ npm run test:e2e
  126 passed (1.7m)          (load average 3.03 at start)
$ npm run test:unit
 Test Files  18 passed (18)
      Tests  461 passed (461)
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
$ grep -n "textarea" src/renderer/app.tsx src/renderer/request/*.tsx
(no matches)
```

Dev-mode check (A8), by hand with a throwaway spec against `DP_PORT=4390 DP_OPEN_BROWSER=0
DP_MONGO_DB=dp_test_a8_devcheck npm run dev` (StrictMode double mount): one `.monaco-editor` in the body editor;
`{"a":1}` typed, `X` appended, Headers → Body tab switch, JSON → XML switch, `Y` appended → the editor shows
`{"a":1}XY`. Page errors: `WebSocket closed without opened.` only (Vite's client in dev; AGENTS.md: no HMR). The spec
was deleted and the dev server stopped.

PASS — the textarea is gone; every existing journey, including Edit → type → send (`bodies.spec.ts`), the 2 MiB
typed body, templates and the CSP/pageerror check, passes with the editor.

**Drift:**
- decision — the plan moved `BodyEditor` and `bodyOfType` into `src/renderer/request/body-editor.tsx` → they stay in
  `app.tsx`, and the new editor is `BodyTextEditor` in `src/renderer/request/body-text-editor.tsx`. `BodyEditor`
  renders `RowsEditor` and `PartsEditor` (the Form and Multipart editors, M3 slice 3); moving it without them makes
  the new file and `app.tsx` import each other, and moving them is slice 3's ground. Same reason as phase 1's drift.
- decision — typing behaviour (plan review): Monaco's defaults are kept. Tab inserts indentation instead of moving
  focus (Ctrl+M, or Ctrl+Shift+M on macOS, toggles Tab to move focus); brackets and quotes auto-close; Enter
  auto-indents. No spec covers these: `fillBody` uses `insertText` or paste, which bypass them.
- decision — `bodies.spec.ts` "the form is left alone" after a refused Edit of the 2 MiB body was `toHaveValue(text)`
  → the URL is checked in place, and at the end of the test the form is sent again and the captured body equals the
  2 MiB text. The editor draws only the lines in view, so a drawn-text check could not cover 2 MiB.
- note — the throwaway database `dp_test_a8_devcheck` from the dev check is left in MongoDB; drop it with the usual
  test-database cleanup.

## Phase 4 — An unchanged resend from Edit or from a saved request with a BOM and CRLF body sends the stored bytes; typing into it keeps them; a mixed-endings body shows the note and sends the model's line endings after an edit

- **Executor:** lz-build → routed to lz-e2e
- **Status:** in-progress

**Routed:** the plan assigns this phase to lz-e2e: the risk is what the editor writes back, observable only at the
wire through a real browser under the CSP (`test-strategy.md` T1.3). Run `/lz-e2e body-code-editor`. Phase 5 follows
it.

## Phase 4 — An unchanged resend from Edit or from a saved request with a BOM and CRLF body sends the stored bytes; typing into it keeps them; a mixed-endings body shows the note and sends the model's line endings after an edit

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-04
- **Finished:** 2026-12-04

**Gate:** every scenario's risk is what the editor writes back to the form, observed at the wire through the built
app under the CSP (`test-strategy.md` T1.3, "the record is built from the editor model"). The mapping rule itself is
unit-tested in phase 2 and is not repeated here. No risk was routed.

**Changed**
- `e2e/body-editor.spec.ts` — new, 7 scenarios against the capture server. Calls are recorded through the app's own
  `send` operation and saved requests through `saveSavedRequest` (`callOperation`), then the page is reloaded so
  History and the saved list show them; each scenario seeds its own path. Waits are on conditions only.
  1. a BOM and CRLF body from Edit is sent unchanged, and typing into it keeps both
  2. a line break typed into a CRLF body is CRLF
  3. a saved request with a BOM and CRLF body is sent unchanged when reopened
  4. a body with mixed line breaks says so, is sent unchanged, and is LF once edited
  5. a body with a lone CR says so, is sent unchanged, and is LF once edited
  6. an XML body from Edit can be typed into and sent, with no page error or CSP violation
  7. switching JSON to XML and back keeps what was typed

**Verification**

```
$ npm run build && npx playwright test e2e/body-editor.spec.ts
  7 passed (4.4s)
$ npx playwright test e2e/body-editor.spec.ts --repeat-each=3
  21 passed (12.3s)
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
```

**Red runs (the behaviour existed, so each mechanism was broken in `body-text-editor.tsx` or `app.tsx`, rebuilt,
run, and restored)**

| Mutation | Red scenarios and the failing assertion |
|---|---|
| Rule bypassed on write (`onText(model.getValue())`, the plan's named red run) | 1 — `toBe(BOM + '{\r\n  "a": 1\r\nX}')` at line 120: the BOM is lost |
| Model text written to the form when it is built, raw (the rejected "model as source of truth") | 1 — `.equals(first)` Expected true, Received false; 3, 4, 5 — the unchanged sends |
| Model text written to the form when it is built, through the rule | 4 — `toBe('a\r\nb\nc')` line 163; 5 — `toBe('a\rb')` line 176 |
| Line-break note not rendered | 4, 5 — `expect(locator).toContainText` on the note |
| `bodyOfType` drops the text on a type switch | 7 — Expected `{"k":1}`, Received `""` |
| Model always LF **and** rule bypassed | 1 — line 120; 2 — `toBe('line1\r\nline2\r\nline3')` line 128 |

Scenario 2 stays green when only one of `setEOL` and the rule is removed: either one alone keeps a typed line break
as CRLF at the wire, so it guards the pair, shown red with both removed. Scenario 6 (XML) guards the absence of page
errors and CSP violations rather than a single mechanism; it was not mutated.

PASS — an unchanged body from Edit or a saved request is sent byte-for-byte, typing keeps a BOM and CRLF, mixed and
lone-CR bodies warn and become LF only when edited, and a type switch keeps the text; each mechanism has a scenario
that fails without it, and the spec ran 3× clean.

**Drift:**
- decision — the plan's first scenarios used a JSON body for both the BOM and the typed-line-break checks → the
  line-break check (scenario 2) uses a Text body, because Monaco's JSON auto-indent would add spaces after Enter and
  the scenario is about the line break.
- note — `e2e/body-editor.spec.ts` was first written with a literal U+FEFF character for `'\uFEFF'`, as in phase 2;
  replaced with the escape (`grep -c $'\xef\xbb\xbf' e2e/body-editor.spec.ts` → 0) before the red and repeat runs.

## Phase 5 — Screen 01's request area matches the design for the body; every gate green; records updated

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-04
- **Finished:** 2026-12-04

**Changed**
- `context/changes/body-code-editor/shot-phase5-body.png` — the workspace at 1440×900 on the Body tab with a JSON
  body; `design-01-workspace.png` — screen 01 exported from `~/Documents/digital-pigeon.pen` (node `pyg23`), for the
  author's side-by-side judgement (M3 exit criterion 1).
- `e2e/support.ts` — `fillBody` pastes any text with a line break (not only text over 5,000 characters), and after
  filling checks that the editor draws the requested text when it is short and its lines do not wrap; the paste moved
  to a local `pasteInto`.
- `context/foundation/test-strategy.md` — T1.3's coverage cell names `e2e/body-editor.spec.ts` and
  `src/renderer/request/body-text.test.ts`; a `revised:` line for this change. T3.2 unchanged (manual).
- `context/foundation/roadmap.md` — M3 slice 1: "built 2026-12-04, awaiting review".

**Verification**

```
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
$ npm run test:unit
 Test Files  18 passed (18)
      Tests  461 passed (461)
$ npm run test:integration
 Test Files  16 passed (16)
      Tests  449 passed (449)
$ npm run test:e2e
  133 passed (1.8m)                 (before the fillBody fix; load average 1.47)
$ npx vitest run --project integration src/core/send.int.test.ts -t "T1"
      Tests  70 passed | 14 skipped (84)
$ git diff --stat -- src/core src/server
(empty: no change in src/core or src/server)
— after the fillBody fix —
$ npm run test:e2e
  133 passed (1.8m)
$ npm run typecheck && npm run lint
(no errors) · All matched files use the correct format.
```

Red run of the new `fillBody` check: with the old condition restored (multi-line text typed with `insertText`), the
screenshot scenario failed in `fillBody` — `the body shown as "{\n  \"customerId\": …}"`, `- Expected - 5`,
`+ Received + 6`; with the fix it passed and produced `shot-phase5-body.png`, whose seven lines match the text
given.

PASS — all five gates green after the last change; the screenshot is in the change folder for the author's
judgement. The M3 exit criterion "the request body is edited in the numbered code editor, and sending it records the
same bytes" is met by phases 3–4 and stays unticked in the roadmap until the change is reviewed and merged.

**Drift:** defect — in phase 3's e2e helper, not the plan: `fillBody` typed multi-line text with
`keyboard.insertText`, and Monaco's typing behaviours (auto-indent after a line break, an auto-closed `}`) changed
the text; the first phase-5 screenshot showed nested indentation and an extra `}` on line 7. No spec typed a
multi-line body, so every spec passed with the defect. Fixed forward in `e2e/support.ts` (paste for text with a line
break; a drawn-text check inside `fillBody`, shown red above). The plan's typing-behaviour decision (phase 3,
Monaco defaults kept) is unchanged; this was the helper standing in for a user's paste.

## Review follow-up — fix-now findings F1, F2, F3 and the F4 roadmap note (`review.md`)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-04
- **Finished:** 2026-12-04

**Changed**
- `e2e/body-editor.spec.ts` — two scenarios added (9 in all): "Edit of a call replaces a JSON body already in the
  form, and typing edits the new one" (F2a) and "two separate edits land in the order typed" (F2b).
- `context/foundation/roadmap.md` — M3 slice 3's row notes that it moves `RequestForm`, `BodyEditor`, `RowsEditor`
  and `PartsEditor` out of `app.tsx` together (F4, accepted).
- No source change: `src/renderer/request/body-text-editor.tsx` and `src/renderer/app.tsx` are as phase 5 left them
  (each mutation below was restored and the build rerun).

**F1 — red run of the hidden-picker claim: the claim was wrong.** With `if (hidden) return null;` in
`BodyTypePicker` (unmounted on other tabs):

```
$ npm run build && npx playwright test e2e/shell.spec.ts e2e/bodies.spec.ts e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts
  28 passed (23.4s)
```

No spec detects the difference. `multipart-edit-failures.spec.ts:172` reads the picker while the form is behind an
opened call, but the Body tab is still selected there, so the picker is rendered either way. Phase 1's statement
that this spec is the reason for hiding rather than unmounting is incorrect. Hiding instead of unmounting on other tabs
has no consequence a user or a test can observe; it is kept, consistent with the request panels, which stay mounted
and hidden. No test is added, since there is no behaviour to protect.

**F2 — red runs for the two phase 3 mechanisms.** (a) With `replaced` dropped from the rebuild effect's
dependencies, the existing specs (`bodies`, `templates`, `body-editor`, `saved-requests`) all passed — 41 passed:
every existing Edit started from a reload or an empty body, so the editor was always freshly mounted. The new
scenario covers the case where it is not:

```
$ npx playwright test e2e/body-editor.spec.ts      (replaced dropped)
  1) Edit of a call replaces a JSON body already in the form, and typing edits the new one
    the body shown as "{\"recorded\":1}"   Expected: "{\"recorded\":1}"   Received: "{\"typed\":0}"
  1 failed · 8 passed
```

(b) With a rebuild on every text change (`[editor, language, replaced, text]`, the rejected `MonacoBody` approach):

```
$ npx playwright test e2e/body-editor.spec.ts      (rebuild on text)
  1) a line break typed into a CRLF body is CRLF          line 128, - Expected - 3 + Received + 3
  2) two separate edits land in the order typed           Expected: "abc"   Received: "cab"
  2 failed · 7 passed
```

**Verification**

```
$ npm run build && npx playwright test e2e/body-editor.spec.ts
  9 passed (5.4s)
$ npx playwright test e2e/body-editor.spec.ts --repeat-each=3
  27 passed (15.5s)
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
```

**F3 — correction to phase 3's note.** Phase 3 recorded that `dp_test_a8_devcheck` was left in MongoDB.
`test-support/mongo-global-setup.ts:58-69` drops every `dp_test_*` database at integration setup, and phase 5 ran
`npm run test:integration` after the dev check; a read-only `listDatabases` during the review found no `dp_test_*`
database. Nothing is left behind.

PASS — F2's mechanisms each have a scenario that fails without them, shown red and run 3× clean; F1's claim is
corrected (no observable behaviour, no test); F3's note is corrected; F4's note is in the roadmap.

**Drift:** decision — F1 asked for a red run of the hidden picker → the run showed nothing depends on it, so the
finding resolves as a corrected claim rather than a test. Also: the F2b mutation also turned "a line break typed into
a CRLF body is CRLF" red, because a rebuild after each keystroke resets the cursor before the typed text.

## Code review follow-up — host `/code-review` findings, 2026-12-04

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-04
- **Finished:** 2026-12-04

Host `/code-review` reported one important finding and four nits. Fixed: the important one (a BOM that cannot be
removed) and two nits (a type switch resets the editor; the line-break note outlives an edit). Kept as recorded
decisions: JSON diagnostics and formatting off in every editor (plan, Out of scope) and Tab indenting (phase 3
decision).

**Changed**
- `src/renderer/request/body-text.ts` — `fromEditor('')` returns `''`: an emptied editor is an empty body, without
  the BOM the model never showed.
- `src/renderer/request/body-text.test.ts` — "writes an emptied body as empty, without the BOM", written first and
  seen red (`1 failed | 24 passed`) before the fix.
- `src/renderer/request/body-text-editor.tsx` — the model is rebuilt only when `replaced` changes; a type switch calls
  `monaco.editor.setModelLanguage` on the existing model (language read through `latest`); the content listener
  clears `changesOnEdit` after the first edit.
- `e2e/body-editor.spec.ts` — "emptying a body that starts with a BOM sends an empty body"; "switching the body type
  keeps the undo history"; the mixed and lone-CR scenarios assert the note is gone after the edit (11 scenarios).

**Red runs (each fix reverted, rebuilt, run, restored)**

| Reverted | Red scenario and assertion |
|---|---|
| `fromEditor` empty-text return | emptying a body that starts with a BOM — Expected 0, Received 3 |
| Rebuild on type switch (`language` back in the rebuild's dependencies) | switching the body type keeps the undo history — Expected `""`, Received `"undoable"` |
| Note not cleared on edit | mixed and lone-CR scenarios — `toHaveCount(0)`, Received 1 (lines 169, 183) |

**Verification**

```
$ npx vitest run --project unit src/renderer/request/body-text.test.ts
      Tests  25 passed (25)
$ npm run build && npx playwright test e2e/body-editor.spec.ts --repeat-each=3
  33 passed (17.5s)
$ npm run test:unit
      Tests  462 passed (462)
$ npm run test:e2e
  137 passed (2.4m)
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
```

`npm run test:integration` not rerun: no file under `src/core`, `src/server` or `test-support` changed since phase 5's
green run (449 passed).

PASS — an emptied BOM body sends nothing, a type switch keeps the model and its undo history, and the note clears
after the first edit; each fix has a scenario shown red without it.

**Drift:**
- decision — the review offered a minimal fix (empty editor → empty body) or a visible "remove BOM" action → the
  minimal fix, as recommended in the session; `/lz-build` was invoked without choosing. A BOM before other text
  still stays invisible and is kept, as "Keep bytes until edited" requires.
- decision — the undo scenario starts from a Text body with one word: in JSON, typing `{` auto-inserts `}`, so one
  undo step leaves `{}`; in plaintext, undo steps by word. The first two attempts at its expected value were wrong
  for those reasons, not because the editor reset.

## Second code review follow-up — 2026-12-05

- **Executor:** lz-build
- **Status:** done

**Source:** second `/code-review` pass, 2026-12-04: no blocking findings, five nits. Author: apply 1–3 and the
comment for 5; accept 4 and 5.

**Changed**
- `src/renderer/monaco.ts` — the `jsonDefaults` comment no longer says a shown body is read-only; it states the
  editable request body gets the same reduced JSON features, per plan.md Out of scope (nit 1). `useBodyEditor` comment
  states the options are read once at creation (nit 5).
- `src/renderer/request/body-text-editor.tsx`, `src/index.css` — the line-break note is styled through the class
  `body-line-break-note`, not its test id (nit 2).
- `e2e/support.ts` — `fillBody(page, '')` checks the editor shows an empty body before returning (nit 3).

**Red run (helper check)**

| Reverted | Red scenario and assertion |
|---|---|
| `Delete` press removed from `fillBody` | emptying a body that starts with a BOM — fails inside `fillBody` (`support.ts:375`): Expected `""`, Received `"{\"a\":1}"` |

**Verification**

```
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
$ npm run test:unit
      Tests  462 passed (462)
$ npm run build && npx playwright test e2e/body-editor.spec.ts --repeat-each=3
  33 passed (25.0s)
$ npm run test:e2e
  137 passed (2.6m)
```

`npm run test:integration` not rerun: no file under `src/core`, `src/server` or `test-support` changed.

PASS — no production behaviour changed; the empty-body path of the helper now checks what the editor shows.

**Accepted**
- Nit 4 — each keystroke copies the model text and rewrites line breaks with a regex. The previous text box
  re-rendered the app on each keystroke; the spike measured under 100 ms per edit on a 2 MiB body. Writing back on a
  delay or on send would change the form being the source of truth. Revisit on observed lag.
- Nit 5 — `useBodyEditor` ignores `readOnly` and `ariaLabel` changes after mount; no caller changes them. Documented
  on the hook.

**Drift:** none

## Literal BOM cleanup — 2026-12-05

- **Executor:** lz-build
- **Status:** done

**Source:** standing rule "Write invisible characters in source as escapes" (`lessons.md`, promoted 2026-12-05).
Author: "fix all 7 now".

**Changed**
- `src/renderer/app.tsx:3395`, `:3602` (2), `src/core/body-format.test.ts:130`, `:167`, `:232`, `:261` (4),
  `src/core/saved-request-store.int.test.ts:77` (1) — each literal U+FEFF replaced with `﻿` inside the same
  single-quoted string. `oxfmt --write` then wrapped `app.tsx:3602` onto two lines; the escapes stayed escapes.

**Verification**

```
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
$ npm run typecheck
(no errors)
$ npm run lint
exit 0
$ npm run test:unit
      Tests  462 passed (462)
$ npm run test:integration
 Test Files  16 passed (16)
      Tests  449 passed (449)
$ npm run build && npm run test:e2e
  137 passed (1.8m)
```

PASS — no literal BOM left in `src`, `e2e` or `test-support`; the strings hold the same characters.

**Drift:** decision — `src/core/body-format.test.ts` and `src/core/saved-request-store.int.test.ts` are outside the
plan's paths and `change.md`'s boundary; edited at the author's request, with no behaviour change.
