---
change_id: body-code-editor
produced-by: lz-research
questions: 5
updated: 2026-12-04
---

# Research: the request body in an editable code editor

## Questions asked
1. Where is the request body text held, what writes it, and how does it become what is sent and saved? — **answered**
2. How is Monaco loaded and configured today, and which parts can an editable editor reuse? — **answered**
3. Which e2e specs and locators depend on the body textarea and the body type group? — **answered**
4. How are the tab row and body type picker built and styled? — **answered**
5. What did earlier changes record about Monaco in this renderer? — **answered**

## Findings

### 1. Body text: holder, writers, and the path to the wire

**Answer:** The body lives in `form.body` (a `BodyInput`) inside App's single `form` state. JSON, XML and Text share
one `{type, text}` shape. Five paths replace the whole form; one path (typing, or a body type switch) changes it
through `RequestForm`'s `onChange`. Send and Save pass `form` through `requestOf`, which leaves a text body untouched,
and `wire.ts` encodes the string with `TextEncoder`.

**Evidence**
- `src/core/wire.ts:23-29` — `BodyInput`: `none`, `{json|xml|text, text}`, `{form, rows}`, `{multipart, parts,
  boundary?}`.
- `src/renderer/app.tsx:109`, `:218` — `type Form = RequestForm`; `const [form, setForm] = useState<Form>(EMPTY_FORM)`.
- `src/renderer/app.tsx:1721-1730` — `bodyOfType`: switching among JSON/XML/Text keeps `text`; to None drops it; Form
  and Multipart start empty unless already that type.
- `src/renderer/app.tsx:1759-1766` — the textarea (`aria-label="Body text"`), `value={body.text}`,
  `onChange` writes `{...body, text: e.target.value}`.
- `src/renderer/app.tsx:2455` → `:507-510` — `RequestForm` passes the new body up; `changeForm` ends a pending
  Edit/open, then `setForm`.
- Whole-form replacements, each bumping `formIdentity` except where noted:
  - Edit of a call: `:552` (`setForm({...loaded})`, from `formFromCall`, `src/core/form-from-call.ts:44-55` for text);
  - template open: `:581`;
  - saved request open: `:611`;
  - New: `:665` (`changeForm(EMPTY_FORM)`);
  - the five also reset link, folder and name (`:548-553`, `:577-585`, `:611-624`, `:666-670`).
- `src/renderer/app.tsx:124-135` — `requestOf` filters nameless rows and empty parts; a text body passes as is.
- `src/core/wire.ts:155` — `bytes: new TextEncoder().encode(text)`.

**Verified by:** reading; `grep` for every `setForm(` call site (`:509`, `:552`, `:581`, `:611`, plus `changeForm` at
`:665`).

**Confidence:** high.

### 2. Monaco in this renderer today

**Answer:** One Monaco build (`monaco-editor` 0.57.0, `package.json:38`) is imported once at module scope with only
the JSON and XML languages, bundled workers, the `pigeon` theme, and JSON features switched off globally. Every
editor is read-only and created by `useBodyEditor`; `setModel` swaps whole models.

**Evidence**
- `src/renderer/app.tsx:3-12` — import order matters: `internal/common/workers.js` before the editor API; JSON worker
  and XML registration only.
- `src/renderer/app.tsx:84-87` — `self.MonacoEnvironment.getWorker` returns bundled workers; without it the editor
  worker falls back to `blob:`, which the CSP blocks.
- `src/renderer/app.tsx:92-103` — `jsonDefaults` diagnostics off; tokens on; formatting, completion, hovers, symbols,
  colors, folding, diagnostics, selection ranges off. These are global, not per editor.
- `src/renderer/app.tsx:3463-3500` — `useBodyEditor(host, onCreate)`: `monaco.editor.create` with `readOnly: true`
  hard-coded (`:3481`), `links: false`, `wordWrap: 'on'`, `automaticLayout: true` (`:3484`), minimap off; disposes the
  model and editor on unmount; StrictMode's second mount is handled (comment `:3463-3466`).
- `src/renderer/app.tsx:3502-3511` — `setModel(editor, text, language)` creates a new model and disposes the old.
- `src/renderer/app.tsx:3513-3542` — `definePigeonTheme()` defines the colours once.
- `src/renderer/app.tsx:3544-3570` — `MonacoBody`: read-only display, model set in an effect keyed on text/language.
- `src/index.css:152-154`, `:660-664` — `.body-editor` is a fixed `20rem` box with border and radius.

**Verified by:** reading.

**Confidence:** high for what exists; nothing in the repository runs an editable Monaco model.

### 3. e2e dependence on the textarea and the type group

**Answer:** Five spec files use `getByLabel('Body text')`: four with `.fill(…)` or `.toHaveValue(…)`, which only work
on a form control. The body type group is reached through two helpers in `e2e/support.ts`, used 22 times.

**Evidence**
- `e2e/bodies.spec.ts:72` — `fillTextRequest` fills the textarea; used by every body scenario, including a
  `2 MiB + "TAIL"` typed body (`:439-441`).
- `e2e/bodies.spec.ts:119-128` — after Edit: `toHaveValue('{"item":"é"}')`, `toBeInViewport()`, then `fill`.
- `e2e/bodies.spec.ts:465` — `toHaveValue(text)` with the 2 MiB text after a refused Edit ("the form is left alone").
- `e2e/shell.spec.ts:198`, `:207` — fill, then the text survives a tab switch.
- `e2e/templates.spec.ts:110`, `:216` — `toHaveValue` after opening a template.
- `e2e/support.ts:338-353` — `bodyTypeButton` (CSS locator `[role="group"][aria-label="Body type"]
  button[data-type=…]`, works while hidden) and `chooseBodyType` (opens the Body tab, clicks by role).
- `e2e/shell.spec.ts:120`, `:128` — the group is visible on the Body tab and hidden on another tab.
- `e2e/support.ts:31-46` — `bodyLines`/`expectBodyText` read Monaco's drawn `.view-line`s sorted by `top`; this
  reads what is drawn, not the model.
- `grep textarea e2e/` — no other textarea use.

**Verified by:** `grep` over `e2e/`.

**Confidence:** high.

### 4. Tab row and body type picker

**Answer:** The tab row is `RequestForm`'s `role="tablist"` with three tabs; the body type picker is a
`role="group"` of `aria-pressed` buttons inside the Body tab panel's fieldset, under a "Body" legend, so it renders on
its own row below the tabs. Panels stay mounted and are hidden with `hidden`.

**Evidence**
- `src/renderer/app.tsx:2358` — tab state defaults to `'body'`.
- `src/renderer/app.tsx:2360-2364` — tab labels with counts; the Body count is the body type's label.
- `src/renderer/app.tsx:2408-2422` — the tablist.
- `src/renderer/app.tsx:2448-2457` — Body panel holds `BodyEditor`.
- `src/renderer/app.tsx:1740-1757` — fieldset, `<legend>Body</legend>`, the group; pressed buttons, not radios, by
  decision (workspace-shell code review 4, comment `:1742-1743`).
- `src/index.css:597-619` — `.tabs` flex row; `:621-644` — `.segment` styles.

**Verified by:** reading.

**Confidence:** high.

### 5. Recorded Monaco history

**Answer:** Three earlier records bear on an editable editor: the worker/CSP fix, the uncaught service errors from
lazily loaded JSON support, and Monaco's text normalisation (leading BOM dropped, one end-of-line type per model).
A resize loop between Monaco and the main pane's scrollbar was also recorded.

**Evidence**
- `context/archive/editor-and-formatting/record.md:69-72` — editor worker fell back to `blob:` and the CSP blocked it;
  five "depends on UNKNOWN service" uncaught errors from `jsonMode`.
- `context/archive/editor-and-formatting/record.md:73` — "Monaco drops a leading BOM from the model
  (`pieceTreeTextBufferBuilder.js:71`) and keeps one end-of-line type per model."
- `context/archive/editor-and-formatting/record.md:63` — "the form's body box stays a text box" was that change's
  out of scope.
- `context/archive/workspace-shell/record.md:58` — automatic layout and the main pane's scrollbar resized each other on
  a 1 MiB response; `:63` — role queries skip elements in hidden panels.
- `context/foundation/lessons.md:253-261` — a clean-console claim must include `pageerror`, not only `console`.
- `context/foundation/test-strategy.md:65` — T3.2 (Monaco highlighting and editor behaviour) is manual.

**Verified by:** reading.

**Confidence:** high.

## What the code does not say

- **The form keeps bytes the user never sees as typed.** Edit loads a text body decoded with `ignoreBOM: true`
  (`src/core/form-from-call.ts:28-30`), so a leading U+FEFF and CRLF / mixed line endings reach `form.body.text`
  unchanged. Saved requests store them too (`src/core/saved-request-store.int.test.ts:77`: `'﻿line 1\r\nline 2'`),
  and an unchanged Edit-and-send relies on it (`src/core/form-from-call.test.ts:57`, `:62`; `replay.int.test.ts:98`).
  Nothing in the renderer asserts that the displayed text equals `form.body.text`.
- **The textarea already normalises on the first keystroke** (unverified in this app; HTML spec behaviour): a
  textarea's `value` reports line breaks as LF, so `e.target.value` turns CRLF into LF once the user types. Until a
  keystroke, `form.body.text` keeps the loaded string. No test covers editing a CRLF body in the form.
- **JSON features are off for every editor.** `jsonDefaults` (`:92-103`) is module-global; a request editor gets the
  same reduced JSON support as the read-only views, whatever its own options.
- **Hidden panels.** The Body panel stays mounted while another tab shows (`:2358` comment). A Monaco editor with
  `automaticLayout` inside a `hidden` panel has zero size until shown.
- **`readOnly` is not a parameter.** `useBodyEditor` hard-codes it (`:3481`); `MonacoBody` replaces the model whenever
  `text` changes (`:3557-3559`), which in an editable editor would reset the cursor on every keystroke if fed from
  form state.

## Surprises

1. **An editable Monaco model cannot hold every text the form holds today.** It drops a leading BOM and keeps one
   end-of-line type (`editor-and-formatting/record.md:73`). Loading `'﻿line 1\r\nline 2\n'` into a model and
   reading it back does not return the same string. The change's boundary says send, save, Edit and replay "carry the
   same text as before"; this is the case where they would not, unless the form's string is kept apart from the
   model's text until the user edits.
2. **`fill` and `toHaveValue` stop working.** Monaco's input element is a hidden textarea that holds only a window of
   text; the four specs using `getByLabel('Body text').fill/toHaveValue` need another way in, including the 2 MiB typed
   body in `bodies.spec.ts:439-441`, where typing character by character is not practical.
3. **A 2 MiB one-line body is a supported input** (`bodies.spec.ts:439`). In a read-only editor the app pages text in;
   in an editable editor the whole string is one model. How Monaco 0.57 performs editing a 2 MiB line was not checked.

## Prior art found

- `context/archive/editor-and-formatting/record.md` — Monaco set-up, worker/CSP fix, rejected alternatives (no-worker,
  `editor.main.js`, `blob:` in CSP, a Monarch JSON grammar). Holds.
- `context/archive/workspace-shell/record.md` — design tokens, hidden-panel rule, resize loop, F2 ("the request body is
  a textarea, not the design's numbered editor"). Holds.
- `context/foundation/lessons.md` — spike "Not tried" rule (`:32-53`), `pageerror` observation (`:253-261`).

## Unanswered

- Monaco 0.57's behaviour when editing a multi-megabyte single-line model (responsiveness, memory). Settled only by
  running it in this renderer: a spike, under the "Not tried" rule.
- Whether Playwright can set an editable Monaco model's text reliably for the 2 MiB case (paste through the clipboard,
  `keyboard.insertText`, or a model API) without a test-only hook in production code (rejected before:
  `editor-and-formatting/record.md:61`).
- Whether the textarea's CRLF-to-LF normalisation on edit (above) is current behaviour in Chrome 157 in this app.
  One manual or e2e check settles it, and it sets the baseline "same text as before" is measured against.
