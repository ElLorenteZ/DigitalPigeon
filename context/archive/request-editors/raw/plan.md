---
change_id: request-editors
status: draft
produced-by: lz-plan
created: 2026-12-07
updated: 2026-12-07
revision: 2 — plan review 2026-12-07: refusal check runs on requestOf(form) (finding 1), stale file reads by token (2), parity limited to header causes (3), refused row hidden behind the Body tab put out of scope (4), T1.3 cell (5), file-box port corrected (6)
inputs: [change.md, research.md]
---

# Plan: Restyle the query, headers, form and multipart editors, and move the request form out of app.tsx

## Approach

First the request form moves out of `app.tsx` with no change in behaviour, as one commit-sized step:
- `RequestForm`, `BodyEditor` (with `BODY_TYPES`, `bodyOfType` and `BodyTypePicker`), `RowsEditor` and `PartsEditor`
  (with its module counter `nextPartRowId`) move into files under `src/renderer/request/`.
- The helpers they share with `App` and the response views move into modules that `app.tsx` imports:
  - `errorText` and `sizeText` go to a renderer-wide module;
  - `Row`, `noFilePicked`, `nonEmpty` and `requestOf` go to `src/renderer/request/form-state.ts`. `requestOf` is
  what Send, Save and curl use, so the refusal check in phase 3 can run on the same request.
- Nothing under `src/renderer/request/` imports from `app.tsx` (`body-code-editor` review F4).
- The e2e suite must pass with no spec edited. That is what shows the move changed nothing.

Every visual change comes after the move, in the new files. Each one ports the e2e locators it breaks in the same
phase.

The design's visible text is followed:
- "Add parameter", "Add header" and "Add field" for the tables;
- "Add text part" and "Add file part" for multipart;
- an × icon in place of "Remove", with an `aria-label` that names the row, such as `Remove header 2`.

Input labels stay as they are (`Header name {n}`, `Part file {n}` and so on), because 70+ locators use them.

**Refused headers.** The renderer marks a refused row live, as the author chose (2026-12-07). It does this by calling
the refusal rules that core already uses, without copying them:
- A new pure function, `refusedHeaders(form)` in `src/renderer/request/`, first applies `requestOf(form)`, the same
  filtering Send uses (`app.tsx:703, 1560`), then runs `checkedHeaderValue` (exported, `src/core/wire.ts:54-98`) on
  each remaining header row. Checking the form as typed would disagree with Send: an unnamed or unpicked multipart
  part is dropped before sending, which can leave no body and so no `Content-Type` refusal (`wire.ts:123`).
- It adds the one header refusal that lives in `buildWireRequest`: a typed `Content-Type` with a multipart body
  that encodes, that is, has at least one part after filtering (`wire.ts:123, 176-183`).
- A unit test checks it against `buildWireRequest` case by case. If the two ever disagree, the test goes red.

Send is not changed: the server still refuses and the response area still shows "Not sent: …".

**Multipart.** The Text/File switch changes a part's kind and clears the typed value or picked file; the part's name
stays (author, 2026-12-07).

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Run the check on the form as typed, `refusedHeaders(headerRows, body)` (revision 1) | Disagrees with Send when `requestOf` drops parts: a multipart body whose only part is unpicked plus a typed `Content-Type` is marked refused and sends (plan review finding 1). A parity test feeding the same unfiltered body to both functions stays green. |
| Mark the refused row only after a failed Send | The author chose live (2026-12-07). It also needs the form as it was at Send time, held beside the result. |
| Find the refused row by parsing the server's `Invalid header "X"` message | Couples the UI to an error string. With two rows of the same name, it cannot tell which row is meant. |
| Copy `REFUSED_NAMES` and the name and value checks into the renderer | A second copy of rules that the integration tests check only in core. A future undici refusal added in core would not be marked. |
| Move the four components one at a time, or import the shared helpers back from `app.tsx` | Makes `request/*` and `app.tsx` import each other (`body-code-editor` review F4). |
| Restyle in place in `app.tsx`, then move | A move mixed with visual changes cannot be checked by "e2e green with no spec edited". |
| Switch keeps both the text value and the file while toggling | The author chose "switch clears". It also adds hidden state per row that Save and "Unsaved changes" would have to ignore. |
| Query notice composed in the renderer with `URLSearchParams` | A second encoder that can disagree with `withQuery` (`wire.ts:213-224`). The author deferred the notice (2026-12-07). |
| Keep the native file input visible | Does not match the design's file box with "Choose file…". |
| Change `sizeText` to print KB as the design does | `sizeText` is shared with `PartsList` (`app.tsx:2702`) and `CompletionView` (`:3323`), which belong to slices 4 and 5. |

## Out of scope

- **The query notice** ("Sent as the URL's query string, in this order: …"). The author deferred it on 2026-12-07,
  because it needs `withQuery` exported from `src/core`. Phase 6 records it as an open decision in `roadmap.md`.
- **Disabling Send while a row is refused.** It is not drawn and was not decided; the server still refuses.
- **KB units.** `sizeText` keeps KiB/MiB everywhere, including the file box.
- **Stable row keys** for the name/value tables. Rows stay keyed by index (`app.tsx:1861`).
- **A signal for a refused header outside the Headers tab.** Choosing Multipart on the Body tab can make an existing
  `Content-Type` row refused; the mark shows only on the Headers tab, and the tab count is unchanged. Not drawn in
  screen 07, so not built (M3 rule); the Send result still says "Not sent: …".
- Editing a part's content type, and per-part headers (`multipart-with-file-copies` §3).
- The "Not sent: …" text in the response area (slice 4).
- Restyling the JSON / XML / Text editor and the body type picker (slice 1). They only move.
- Any change in `src/core/` or `src/server/`. `REFUSED_NAMES` stays unexported.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | `checkedHeaderValue` and `buildWireRequest` can be imported by the renderer with nothing new in the bundle. Evidence: the renderer already imports `buildWireRequest` (`app.tsx:66, 1580`), and `checkedHeaderValue` is exported (`wire.ts:74`). | Phase 3 would need a core export, which is outside the boundary. | no, verified by reading |
| A2 | Besides `checkedHeaderValue`, the only header-row refusal is the multipart `Content-Type` check (`wire.ts:172-183`). `host`, `connection` and `content-length` are managed, not refused (`:161, 185-196`). | The live mark would miss a refusal. The phase 3 parity test catches any case it lists, but not one it omits. | no, verified by reading |
| A3 | Only one body editor is mounted at a time (`BodyEditor`, `app.tsx:1945-1986`), so the Form table's "Add field" and multipart's current "Add field" never both show before phase 5 renames the multipart one. | A strict-mode locator failure in phases 2–4. | no, verified by reading |
| A4 | Playwright's `setInputFiles` on `getByLabel('Part file {n}')` still works when the `<input type="file">` is visually hidden (`sr-only`, not `display: none`) behind a "Choose file…" button. | Phase 5's locator port fails. Fallback: wrap the input in the button's `<label>`. | no. It is unverified, but a fallback exists, and phase 5 checks it first. |
| A5 | No e2e locator for these editors is built from a variable (research Q4 counted literal strings only). | A spec breaks in phases 2 or 5 and is ported there. | no |
| A6 | No spec uses an unscoped `getByRole('radio', {name: 'Text'})` or `'File'`. The new per-part Text/File segment would collide with the body type picker's "Text". | A strict-mode failure in phase 5. Fix: scope the spec to its group. | no. Phase 5 greps for it before starting. |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The request form lives in `src/renderer/request/`, and nothing changes for the user | `app.tsx`, new `request/*.tsx`, a shared helpers module | lz-build | the 4 gates below, plus `npm run test:e2e` with no spec edited, plus 2 greps |
| 2 | The Query, Headers and Form tables look like screen 07, and the Query editor has e2e coverage | `request/rows-editor.tsx`, `src/index.css`, the e2e specs using "Remove" or "Add form field", new `e2e/request-editors.spec.ts` | lz-build | `npx playwright test e2e/request-editors.spec.ts` + full e2e; screenshots |
| 3 | The renderer decides which header rows are refused, exactly as core does | new `request/header-check.ts` + `.test.ts` | lz-tdd | `npx vitest run --project unit src/renderer/request/header-check.test.ts` |
| 4 | A refused header is marked in its own row while typing, with the notice under the table | `request/rows-editor.tsx` (headers), `request/request-form.tsx`, `src/index.css`, `e2e/request-editors.spec.ts`, `test-strategy.md` T1.2 | lz-e2e | `npx playwright test e2e/request-editors.spec.ts`, shown red without the wiring |
| 5 | The multipart parts editor looks like screen 07, with a working Text/File switch and a file box | `request/parts-editor.tsx`, `src/index.css`, `e2e/multipart*.spec.ts`, `edit-and-export.spec.ts`, `panel-actions.spec.ts`, `e2e/request-editors.spec.ts` | lz-e2e | `npx playwright test e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts e2e/request-editors.spec.ts` |
| 6 | Screen 07 is matched, all gates are green, and the records are updated | `context/changes/request-editors/shot-07-*.png`, `roadmap.md`, `test-strategy.md` | lz-build | the five gates in AGENTS.md; byte search; screenshots beside `design-07-request-editors.png` |

### Phase 1 — the request form lives in `src/renderer/request/`, and nothing changes for the user

**Changes:**

Move from `app.tsx`:

| From | To |
|---|---|
| `RowsEditor` (`:1843-1886`) | `request/rows-editor.tsx` |
| `BODY_TYPES`, `bodyOfType`, `BodyTypePicker`, `BodyEditor` (`:1888-1986`) | `request/body-editor.tsx` |
| `nextPartRowId` and `PartsEditor` (`:1988-2141`) | `request/parts-editor.tsx`, in one module so the counter stays shared |
| `RequestForm` (`:2465-2580`) | `request/request-form.tsx` |
| `nonEmpty` and `requestOf` (`:105-122`) | `request/form-state.ts`, imported back by `App` (`:681, 703, 1524, 1560, 1579`) |

Move the shared helpers:
- `errorText` (`:125`) and `sizeText` (`:1977-1981`) go to a renderer module that `app.tsx` imports, for example
  `src/renderer/text.ts`.
- `Row` (`:89`) and `noFilePicked` (`:103`) are exported from `request/form-state.ts`.

`app.tsx` imports these back for `App` (Send, Save, curl), `HeaderTable`, `PartsList` and `CompletionView`.

**Verification:**

```
$ npm run typecheck && npm run lint && npm run test:unit
expected: all pass
$ npm run test:e2e
expected: full suite passes; git diff --stat e2e/ is empty
$ grep -nE "function (RequestForm|BodyEditor|BodyTypePicker|RowsEditor|PartsEditor)\b" src/renderer/app.tsx
expected: no output
$ grep -rnE "from '\.\.?/app'" src/renderer
expected: no output
```

**Done when:** All four commands give the expected result, and no e2e spec is changed.

**Executor:** lz-build. This is a refactor with no behaviour change; the existing suite is the safety net.

### Phase 2 — the Query, Headers and Form tables look like screen 07, and the Query editor has e2e coverage

**Changes:**

`request/rows-editor.tsx` becomes a name/value table:
- a "NAME / VALUE" head;
- the name cell in accent colour;
- a lucide `x` icon button per row, with `aria-label` `Remove {label lower-cased} {n}`;
- an "Add …" link with a lucide `plus`;
- an optional notice slot below.

Callers pass the link text:
- Query: "Add parameter";
- Headers: "Add header", which is unchanged;
- Form: "Add field".

The Form table gets the design's static notice: "Sent with content-type: application/x-www-form-urlencoded unless
a header sets another." This states existing behaviour (`wire.ts`: the default Content-Type is used only when none
is typed).

Styles go in `src/index.css`.

In `test-strategy.md`, extend T1.3's coverage cell with the Query scenario in `e2e/request-editors.spec.ts` (query
rows as received by the capture server), and add a `revised:` line (standing rule).

Port the e2e specs:
- the 7 unscoped `'Remove'` uses, to row-specific names (`edit-and-export.spec.ts:64`,
  `multipart-edit-failures.spec.ts:47-48`, `multipart.spec.ts:214, 253, 277`, `panel-actions.spec.ts:104`);
  multipart rows keep "Remove" until phase 5, so only header, query and form uses change here;
- the 1 `Add form field` use, to "Add field".

Before adding a label, check it against the existing `getByLabel` strings: a new label containing "header name",
"url" and so on would widen an existing locator (`request-header-bar` §4).

New scenario in `e2e/request-editors.spec.ts` (Query had no coverage):
1. Add two query parameters and remove the first with its ×.
2. Send to the capture server.
3. The captured request target carries only the second parameter.

Per the standing rule "Show each test red…", run it once with the × removing the last row instead of its own, and
record the failing assertion.

**Verification:**

```
$ npm run build && npx playwright test e2e/request-editors.spec.ts
expected: passes; and red at the captured-URL assertion with the × wired to the wrong row
$ npm run test:e2e
expected: full suite passes
```

Observation: screenshots of the Query, Headers and Form tabs on the seeded test database, compared with cards
`mF0Iq`, `p7Kcpp` (rows only) and `pXvZs`.

**Done when:**
- the full suite is green;
- the Query scenario was shown red with the mutation;
- the T1.3 cell is updated;
- the three screenshots are in the change folder.

**Executor:** lz-build. The work is a restyle plus characterisation of existing Query behaviour, which belongs to
lz-build per the routing table.

### Phase 3 — the renderer decides which header rows are refused, exactly as core does

**Changes:**

New `src/renderer/request/header-check.ts`:
- `refusedHeaders(form)` applies `requestOf(form)` and returns, for each refused row, its index in the form's
  `headerRows` (so the mark lands on the row as displayed) and the reason. Nameless rows are skipped, as `requestOf`
  skips them.
- Per row it calls `checkedHeaderValue` and catches `InvalidHeaderError`.
- It also refuses a typed `Content-Type` when the body is multipart and would encode, mirroring `wire.ts:176-183`.

Cases in `header-check.test.ts`:
- each of the four refused names, in any letter case;
- a name with a space or colon;
- a value with é, CR or LF;
- a bad and a good `Connection` list;
- `Host` and `Content-Length`, not refused;
- `Content-Type` with a JSON body, not refused, and with a multipart body, refused;
- a nameless row with a bad value, not refused;
- two refused rows, both reported, at their displayed indexes with a nameless row between them;
- a typed `Content-Type` with a multipart body whose only part is unnamed, or an unpicked file part: not refused,
  because Send drops the part and sends no body.

A parity case runs every table through `buildWireRequest(requestOf(form))` (POST, `http://127.0.0.1/`): it must throw
`InvalidHeaderError`, or the multipart `Content-Type` `InvalidBodyError`, exactly when `refusedHeaders(form)` is
non-empty. No fixture uses a body that fails for a body cause (HEAD with a body, a non-printable file part content
type, `wire.ts:126-131`), since those are not header refusals.

**Verification:**

```
$ npx vitest run --project unit src/renderer/request/header-check.test.ts
expected: all cases pass; each written first and watched failing
```

Per the standing rule, two red runs, each recording its expected and received lines:
- with the multipart `Content-Type` branch removed, the parity case fails on that row;
- with the `requestOf` step removed (headers and body checked as typed), the unpicked-part case fails.

**Done when:** The file passes, both red runs are recorded, and `npm run typecheck` passes.

**Executor:** lz-tdd. The phase is a pure rule with cases that can be written before the code.

### Phase 4 — a refused header is marked in its own row while typing, with the notice under the table

**Changes:**

`RequestForm` runs `refusedHeaders(form)` on every render of the Headers panel. Each refused row
gets:
- a red outline on both cells (`#F87171`);
- the name in red;
- `aria-invalid="true"` on its name and value inputs.

Under the table, a notice with a lucide `ban` icon names the first refused row:
- For a refused name, it uses the design's text: "Not sent: {name} is set by the sender, not typed. Remove it to
  send — nothing was recorded."
- For any other refusal, it reads "Not sent: " followed by core's error message, the same text the response area
  shows after a Send.

The Headers tab's count is unchanged. The Send button is unchanged.

Scenario in `e2e/request-editors.spec.ts`:
1. Type `Transfer-Encoding: chunked` in a header row. The name input is `aria-invalid` and the notice is visible.
2. Change the value of another header to `é`. That row is marked too.
3. Remove the refused row with its ×. Its mark and the notice for it are gone.
4. Type the refused header again and press Send. The response area shows "Not sent", and History, filtered by the
   run's unique URL, lists no call. This is T1.2 at the e2e layer.

Show the scenario red per the standing rule. Without the `aria-invalid` and notice wiring, the run should fail at
the `aria-invalid` assertion, not at a missing element.

In `test-strategy.md`, extend T1.2's coverage cell with `e2e/request-editors.spec.ts`, and add a `revised:` line
(standing rule).

**Verification:**

```
$ npm run build && npx playwright test e2e/request-editors.spec.ts --repeat-each=3
expected: 0 failed (read the failure count, request-header-bar §4)
```

Also record the red run's failing assertion.

Observation: a screenshot of the Headers tab with the refused row, compared with card `p7Kcpp`.

**Done when:**
- three clean runs;
- the red run is recorded;
- the T1.2 cell is updated;
- the screenshot is in the change folder.

**Executor:** lz-e2e. The mark is visible only in the rendered form, and the rule itself is covered in phase 3.

### Phase 5 — the multipart parts editor looks like screen 07, with a working Text/File switch and a file box

**Changes:**

Before starting, grep `e2e/` for unscoped `name: 'Text'` and `name: 'File'` role locators (A6).

`request/parts-editor.tsx` becomes a PART / KIND / VALUE table. Each part has:
- a name cell, labelled `Part name {n}`;
- a Text/File segment, a `radiogroup` labelled `Part kind {n}`.
  - Switching Text → File makes an empty file part.
  - Switching File → Text makes `{kind: 'field', value: ''}`.
  - The name is kept in both cases.
- then either:
  - the text value, labelled `Part value {n}`; or
  - a file box: a lucide `file-text` icon, the filename, the size via `sizeText`, and a "Choose file…" button. The
    button opens the visually hidden `<input type="file" aria-label="Part file {n}">`, and "No file" shows when
    nothing is picked. The `part-file-{n}` text becomes "filename · size", without the content type, as the design
    draws it.
- the × button, `Remove part {n}`.

Links "Add text part" and "Add file part" replace "Add field" and "Add file".

A file read that finishes after its row was switched to Text, removed, or switched away and back to File, is dropped.
Each pick takes a token stored on the row; a switch or a new pick replaces it, and `pick` applies its result only
when the row id still holds a file part with the same token. A kind check alone would let an earlier read land in
the fresh file part after File → Text → File.

The accent notice with lucide `copy-check` reads: "A copy of each file is stored with the call when it is sent, so a
replay sends the same bytes after the file is gone from disk."

Port the e2e specs:
- `'Add field'` (4 uses) → "Add text part";
- `'Add file'` (7 uses) → "Add file part";
- the multipart `'Remove'` uses → `Remove part {n}`;
- the `part-file-` text: all 9 visible assertions use `toContainText(<filename>)` (`multipart.spec.ts:77, 169,
  236, 272, 275, 279`, `multipart-edit-failures.spec.ts:56`, `saved-requests.spec.ts:212, 227`) and keep passing
  with the content type dropped; none needs porting. No e2e assertion reads the content type the browser detected;
  what is sent stays covered by the capture-server checks in `multipart.spec.ts`.

Check A4 first: run one existing `setInputFiles` scenario against the hidden input before porting the rest.

New scenario in `e2e/request-editors.spec.ts`:
1. Add a text part and type a value.
2. Switch it to File. The value input is gone.
3. Pick a file through `Part file 1`. The box shows its name and size.
4. Switch back to Text. The value is empty, and the file box is gone.
5. Switch to File, pick a file, and send with this part and one text part. The capture server receives both parts.

Show it red with the switch not clearing the value: the run should fail at the empty-value assertion.

**Verification:**

```
$ npm run build && npx playwright test e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts e2e/request-editors.spec.ts --repeat-each=3
expected: 0 failed
```

Also record the red run.

Observation: a screenshot of the Multipart body with a text part and a file part, compared with card `zATfP`.

**Done when:**
- three clean runs;
- the red run is recorded;
- A4 was confirmed or the fallback was taken and recorded as drift;
- the screenshot is in the change folder.

**Executor:** lz-e2e. The Text/File switch is new behaviour, and it can be seen only in the rendered form with a real
file input.

### Phase 6 — screen 07 is matched, all gates are green, and the records are updated

**Changes:**

Take screenshots of the four cards from an e2e run on the seeded test database, as
`context/changes/request-editors/shot-07-{query,headers-refused,form,multipart}.png`, beside
`design-07-request-editors.png`. These are M3 exit criterion 1. The author judges the alignment.

In `roadmap.md`:
- slice 3's row: status and change;
- under M3 decisions: "Query notice (screen 07): deferred 2026-12-07; needs `withQuery` exported from `src/core`."

In `test-strategy.md`: confirm the T1.2 row from phase 4.

**Verification:**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
expected: all five gates pass; body-safety.spec.ts records no CSP violation
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
expected: no output
```

**Done when:** The five gates and the byte search pass, and the four screenshots and both record updates are in the
change folder and `context/foundation/`.

**Executor:** lz-build. This phase is gates and records, with no new behaviour.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| The live mark disagrees with what Send refuses, because the renderer is out of step with core or checks another request | low | The UI says a header is fine and the send is refused, or the reverse | `refusedHeaders` checks `requestOf(form)`, the request Send builds; phase 3 parity test against `buildWireRequest(requestOf(form))`, with an unpicked-part case. The rule calls core's function and does not copy it. |
| A new label or button name widens an existing `getByLabel` or `getByRole` substring locator | medium | Strict-mode failures across specs | Phases 2 and 5 check new names against existing locator strings; A6 grep |
| A late file read lands in a part switched to Text, or in a fresh file part after File → Text → File | low | A file part reappears, the text part gets bytes, or an earlier file replaces the new pick | `pick` applies its result only with a matching per-row token (phase 5). There is no scenario, because the timing cannot be controlled from Playwright; the code review checks it. |
| The phase 1 move changes behaviour unnoticed, for example a counter duplicated by two modules | low | Late file reads land in the wrong row | `nextPartRowId` moves with `PartsEditor` in one module; e2e is green with no spec edited |
| Text for non-name refusals is not drawn by the design | medium | Copy the author did not approve | Named for the reviewer; it reuses core's message, which users already see after Send |

## For the reviewer

- **Phase 4's notice copy.** The design's sentence, "Not sent: … nothing was recorded", is drawn for a state after
  Send, and the author chose a live mark. The plan uses it verbatim before any Send, and uses core's error text for
  refusals the design does not draw. Check that this reading is acceptable.
- **Phase 1 now moves `requestOf`** with the form (revision 2). It is used by Save and curl as well as Send, so a
  mistake in the move shows across several specs, which phase 1's unchanged e2e run covers.
- **Phase 3's parity test** compares refusal against throwing, not reason against reason. A row refused for two
  causes reports whichever cause `checkedHeaderValue` hits first. That matches Send's message, but it is not
  asserted.
- **Phase 2's executor.** It is lz-build, not lz-e2e, because Query behaviour already exists. The new scenario is
  characterisation, held to the red-run rule all the same.
- **The size unit.** It stays KiB against the design's KB (Out of scope). A reviewer applying "design is the final
  state" strictly may disagree.

## References

- `context/changes/request-editors/research.md` — Q1 component lines and shared helpers; Q2 refusal paths; Q3
  multipart; Q4 locator counts; Q5 design cards.
- `src/core/wire.ts:54-98, 172-183, 213-224` — `checkedHeaderValue`, the multipart `Content-Type` refusal, `withQuery`.
- `src/renderer/app.tsx:66, 1580` — the renderer already imports from `core/wire`.
- `context/archive/body-code-editor/record.md` — the components move together (F4).
- `context/archive/request-header-bar/record.md` §4 — `getByLabel` substring matching; read the failure count with
  `--repeat-each`.
- `context/archive/multipart-with-file-copies/record.md` §3 — part content type and per-part headers left out.
- `context/foundation/lessons.md` — standing rules applied: red runs, test-strategy cell, invisible characters,
  History lookups by unique URL, code review on fixes (applies after build).
