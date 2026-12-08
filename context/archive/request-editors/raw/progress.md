---
change_id: request-editors
produced-by: lz-build
plan: plan.md
updated: 2026-12-08
---

# Progress: Restyle the query, headers, form and multipart editors, and move the request form out of app.tsx

## Phase 1 — the request form lives in `src/renderer/request/`, and nothing changes for the user

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-07
- **Finished:** 2026-12-07

**Changed**
- `src/renderer/request/rows-editor.tsx` (new, 47 lines) — `RowsEditor`, moved unchanged from `app.tsx:1843-1886`.
- `src/renderer/request/body-editor.tsx` (new, 98 lines) — `BODY_TYPES`, `bodyOfType`, `BodyTypePicker`,
  `BodyEditor`, moved unchanged from `app.tsx:1888-1979`; `BODY_TYPES`, `BodyTypePicker` and `BodyEditor` exported.
- `src/renderer/request/parts-editor.tsx` (new, 158 lines) — `nextPartRowId` and `PartsEditor`, in one module, moved
  unchanged from `app.tsx:1988-2139`.
- `src/renderer/request/request-form.tsx` (new, 122 lines) — `RequestForm`, moved unchanged from `app.tsx:2465-2579`;
  the form type is imported as `RequestForm as Form` to avoid the clash with the component name.
- `src/renderer/text.ts` (new) — `errorText` and `sizeText`, from `app.tsx:125` and `:1981-1986`.
- `src/renderer/request/form-state.ts` — exports `Row` (now `[string, string]`, previously a local
  `readonly [string, string]`), `noFilePicked` and `requestOf`; `nonEmpty` added unexported. `noFilePicked` uses the
  file's existing `BodyPart` type.
- `src/renderer/app.tsx` — the moved code and helpers removed (5114 → 4673 lines); imports `RequestForm`,
  `errorText`, `sizeText`, `Row` and `requestOf`; the unused `BodyTextEditor`, `RequestBar`, `Part` and `BodyInput`
  imports removed; `type RequestForm as Form` from the contract replaces the local `type Form = RequestForm`.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit
tsc --noEmit: 0 errors
oxlint: no warnings; oxfmt: All matched files use the correct format.
 Test Files  19 passed (19)
      Tests  510 passed (510)

$ npm run test:e2e
  160 passed (2.0m)
$ git diff --stat e2e/
(no output)

$ grep -nE "function (RequestForm|BodyEditor|BodyTypePicker|RowsEditor|PartsEditor)\b" src/renderer/app.tsx
(no output, exit 1)
$ grep -rnE "from '\.\.?/app'" src/renderer
(no output, exit 1)
```

PASS — the four components and their helpers live under `src/renderer/`, nothing there imports `app.tsx`, and the
full e2e suite passes with no spec edited.

**Drift:** none

## Phase 2 — the Query, Headers and Form tables look like screen 07, and the Query editor has e2e coverage

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-07
- **Finished:** 2026-12-07

**Changed**
- `src/renderer/request/rows-editor.tsx` — the name/value table:
  - a NAME / VALUE head (`aria-hidden`, shown when there are rows);
  - inputs keep their labels `{label} name {n}` / `{label} value {n}`; the name input is in accent colour;
  - a lucide `x` button per row, `aria-label` `Remove {label lower-cased} {n}`;
  - an `addText` link with a lucide `plus`, and an optional `notice` under the table;
  - the `<legend>` is kept, `sr-only`, so the fieldset keeps its name.
- `src/renderer/request/request-form.tsx` — Query passes "Add parameter", Headers "Add header".
- `src/renderer/request/body-editor.tsx` — Form passes "Add field" and the notice with a lucide `info` icon: "Sent with
  content-type: application/x-www-form-urlencoded unless a header sets another."
- `src/index.css` — `.kv-table`, `.kv-head`, `.kv-row`, `.kv-remove`, `.kv-add`, `.kv-note`.
- `e2e/edit-and-export.spec.ts:64`, `e2e/panel-actions.spec.ts:104` — `'Remove'` → `'Remove header 1'` (both remove
  header rows; the helper matches exactly). `e2e/bodies.spec.ts:155` — `'Add form field'` → `'Add field'`.
- `e2e/request-editors.spec.ts` (new) — "query parameters are sent in order, and × removes its own row (T1.3)".
- `context/foundation/test-strategy.md` — T1.3 coverage cell names the new scenario; `revised:` line added.
- `context/changes/request-editors/shot-phase2-{query,headers,form}.png` — screenshots from a throwaway spec on the
  seeded test database (spec deleted after the run).

The multipart `'Remove'` uses (`multipart.spec.ts`, `multipart-edit-failures.spec.ts`) stay for phase 5, as planned.

**Verification**

```
$ npm run build && npx playwright test e2e/request-editors.spec.ts
  ✓  1 e2e/request-editors.spec.ts:44:5 › query parameters are sent in order, and × removes its own row (T1.3) (345ms)
  1 passed (1.6s)

Red run — × wired to remove the last row (`onChange(rows.slice(0, -1))`):
  ✘  1 e2e/request-editors.spec.ts:44:5 › query parameters are sent in order, and × removes its own row (T1.3) (5.2s)
    Error: expect(locator).toHaveValue(expected) failed
    Expected: "second"
    Received: "first"
  1 failed
(code restored; `grep -c "i !== index"` → 1)

$ npm run test:e2e
  161 passed (2.0m)
```

Observation: the three screenshots show the NAME / VALUE head, accent names, × per row, "+ Add parameter",
"+ Add header", "+ Add field" and the Form notice, as cards `mF0Iq`, `p7Kcpp` (rows only) and `pXvZs` draw them.

PASS — the tables follow screen 07, every spec passes after the three ported locators, and the Query scenario goes
red when × removes the wrong row.

**Drift:** decision — the plan expected the red run to fail at the captured-URL assertion → it fails earlier, at the
`Query name 1` value right after the ×, because that assertion was added to show which row went; it is an assertion
on the removed row, not a missing element, so it satisfies the standing rule.

## Phase 3 — the renderer decides which header rows are refused, exactly as core does

- **Executor:** lz-build → routed to lz-tdd
- **Status:** in-progress

**Routed:** `refusedHeaders(form)` is a pure rule with listed cases and a parity check against
`buildWireRequest(requestOf(form))`; the tests can be written before the code, which is lz-tdd's discipline (plan.md
recommends lz-tdd). Run `/lz-tdd request-editors` to execute it. Phases 4 and 5 are lz-e2e; phase 6 returns to
lz-build.

## Phase 3 — the renderer decides which header rows are refused, exactly as core does

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-07
- **Finished:** 2026-12-07

**Changed**
- `src/renderer/request/header-check.ts` (new) — `refusedHeaders(form): RefusedHeader[]`, each entry
  `{index, name, senderOnly, message}`:
  - `index` is the row's position in `form.headerRows` as displayed; nameless rows are skipped, as `requestOf` skips
    them.
  - Each named row goes through core's `checkedHeaderValue`. An `InvalidHeaderError` marks the row, with its message.
  - `senderOnly` is true when the name itself is refused: refused with the value `x`, while `x-{name}` is accepted.
    This separates the four names undici refuses from names with bad characters, without copying core's unexported
    `REFUSED_NAMES`.
  - The multipart rule runs on `requestOf(form)`: when the filtered multipart body still has a part and a
    `Content-Type` row is typed, `buildWireRequest` is asked with one harmless part in place of the parts. Its
    `InvalidBodyError` marks every `Content-Type` row not already marked, with core's message.
  - Rows are returned in display order.
- `src/renderer/request/header-check.test.ts` (new, 41 cases): the four refused names in any case; a name with a
  space or colon; values with é, CR, LF; a bad and a good `Connection` list; `Host`, `Content-Length`,
  `Content-Type` with JSON and a padded value not refused; nameless rows skipped; displayed indexes with a nameless row
  between two refused ones; core's message carried; multipart `Content-Type` refused with a part, not refused with no
  parts, only an unnamed part, or only an unpicked file part; a multipart `Content-Type` next to another refused row;
  with a file part that cannot be sent; with a bad value, reported once. A parity table of 15 forms through
  `buildWireRequest(requestOf(form))`, counting only `InvalidHeaderError` and `InvalidBodyError`, with no body-cause
  fixture.

Cycles: the stub `() => []` went red on all 21 refusal cases (expected a refused row, got `[]`), then the
implementation turned them green. Three more cycles, each red first:
1. a refused row next to a multipart `Content-Type`: `expected [ +0 ] to deeply equal [ +0, 1 ]`, because the first
   version returned early when a row was already refused;
2. a file part with a non-printable content type: the `Content-Type` row carried the body message
   (`'The content type of file part "f" can…' to match /Content-Type header/`), because the first version asked core
   with the real parts;
3. a `Content-Type` row with a bad value: `to have a length of 1 but got 2`, because it was reported twice.

**Verification**

```
$ npx vitest run --project unit src/renderer/request/header-check.test.ts
      Tests  41 passed (41)

Red run 1 — multipart Content-Type branch disabled (`false &&` before the condition):
     × refuses a typed Content-Type with a multipart body that has a part
     × marks a multipart Content-Type row next to another refused row
     × marks a multipart Content-Type row with the header reason when a file part also cannot be sent
     × Content-Type with a multipart part
     × Content-Type with a multipart file part
AssertionError: expected [] to deeply equal [ ObjectContaining{…} ]
AssertionError: expected false to be true // Object.is equality      (the parity case)
      Tests  5 failed | 36 passed (41)

Red run 2 — requestOf step removed (`const sent = { ...form, body: form.body }`):
     × lets a typed Content-Type through with a multipart body of only an unnamed part: …
     × lets a typed Content-Type through with a multipart body of only an unpicked file part: …
     × Content-Type with an unnamed part
     × Content-Type with an unpicked file part
AssertionError: expected [ { index: +0, …(3) } ] to deeply equal []
AssertionError: expected true to be false // Object.is equality       (the parity case)
      Tests  4 failed | 37 passed (41)
(file restored; 41 passed)

$ npm run typecheck   → 0 errors
$ npm run lint        → All matched files use the correct format; no warnings
$ npm run test:unit   → Test Files 20 passed (20); Tests 551 passed (551)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support   → no output
```

PASS — the rule marks what Send refuses, on the request Send builds, and each guard named in the plan goes red when
removed.

**Drift:** decision — the plan said `refusedHeaders` returns "the reason" → it returns `{index, name, senderOnly,
message}`, because phase 4 uses the design's sentence only for a name the sender sets and core's message otherwise.
`senderOnly` comes from probing core with the name, since `REFUSED_NAMES` is not exported and the boundary forbids
changing `src/core`. Also decision — the plan described the multipart rule as mirroring `wire.ts:176-183` → it asks
`buildWireRequest` with a harmless one-part body, after cycle 2 showed the real parts let a body cause replace the
header's reason.

## Phase 4 — a refused header is marked in its own row while typing, with the notice under the table

- **Executor:** lz-tdd → routed to lz-e2e
- **Status:** in-progress

**Routed:** the mark is wiring of the phase 3 rule into the rendered Headers table, observable only in the browser
(plan.md recommends lz-e2e; T1.2's e2e cell is extended there). Run `/lz-e2e request-editors`. Phase 5 is lz-e2e as
well; phase 6 is lz-build.

## Phase 4 — a refused header is marked in its own row while typing, with the notice under the table

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-07
- **Finished:** 2026-12-07

**Risk:** an author types a header that Send would refuse and sees nothing in the row; they learn of it only after
Send, from a message in the response area that does not say which row. Gate: the rule is covered at the unit layer
(phase 3, `header-check.test.ts`); what only a browser shows is the mark and notice on the rendered Headers table, and
the form's Send still being refused end to end (T1.2, e2e cell).

**Changed**
- `src/renderer/request/rows-editor.tsx` — optional `refused: {indexes, noticeId}`. A refused row gets the class
  `refused`, and both inputs get `aria-invalid="true"` and `aria-describedby` pointing at the notice.
- `src/renderer/request/request-form.tsx` — runs `refusedHeaders(form)` on every render and passes the indexes to the
  Headers table. The notice under the table (`data-testid="refused-header"`, lucide `ban`) names the first refused
  row:
  - for a sender-only name, the design's sentence with the name as typed;
  - otherwise "Not sent: " plus core's message.
  The tab count and Send are unchanged.
- `src/index.css` — `.kv-row.refused` (red borders, red name) and `.kv-refused` (error-tinted notice).
- `e2e/request-editors.spec.ts` — scenario "a refused header is marked in its own row while typing, and Send with it
  records nothing (T1.2)":
  1. `transfer-encoding` marks both inputs of row 2 and shows the design's sentence; row 1 is not marked.
  2. A value with é marks row 1. Removing row 2 leaves row 1 marked with core's "Invalid header "Accept"" text.
  3. Fixing the value clears the mark and the notice.
  4. Send with `Expect` shows "Not sent"; History, filtered by the run's unique URL, lists nothing, and the capture
     server receives nothing.
- `context/foundation/test-strategy.md` — T1.2's coverage cell names the scenario and `header-check.ts`; the
  `revised:` line covers T1.2 and T1.3.
- `context/changes/request-editors/shot-phase4-headers-refused.png` — from a throwaway spec on the seeded test
  database (deleted after the run).

**Verification**

```
Red run — the scenario written first, run against the build without the mark and notice wiring:
  ✘  1 e2e/request-editors.spec.ts:70:5 › a refused header is marked in its own row while typing, and Send with it records nothing (T1.2) (5.1s)
    Error: expect(locator).toHaveAttribute(expected) failed
    Expected: "true"
    Received: ""
  1 failed

$ npm run build && npx playwright test e2e/request-editors.spec.ts --repeat-each=3
  6 passed (4.9s)

$ npm run lint      → All matched files use the correct format; no warnings
$ npm run test:e2e
  162 passed (2.0m)
```

Observation: the screenshot shows the `transfer-encoding` row outlined red with its name in red, and the error-tinted
notice with the `ban` icon and the design's sentence, as card `p7Kcpp` draws it.

PASS — the mark appears and clears while typing, on the right row, and a Send with a refused header still records
nothing. The red run failed at the `aria-invalid` assertion on a present element, not at a missing one.

**Drift:** none

## Phase 5 — the multipart parts editor looks like screen 07, with a working Text/File switch and a file box

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-07
- **Finished:** 2026-12-07

**Risks:**
- A part switched between Text and File keeps the old value or file, so it shows one thing and sends another.
- A file can no longer be picked once the native input is hidden behind "Choose file…".
- A file read still running when the part is switched lands in the fresh part.

All three are seen only with a real file input and the rendered form. The encoding of parts is covered below this
layer (`multipart.test.ts`, T1.3).

**Changed**
- `src/renderer/request/parts-editor.tsx`:
  - a PART / KIND / VALUE table;
  - per part, a Text/File group labelled `Part kind {n}`, made of pressed buttons, not radios, for the same reason
    as the body type picker: an arrow key would otherwise switch the kind. Switching clears the value or file and
    keeps the name;
  - a file box: lucide `file-text`, `part-file-{n}` reading "filename size" or "No file", and a "Choose file…"
    `<label>` wrapping the visually hidden `<input type="file" aria-label="Part file {n}">`;
  - × `Remove part {n}`;
  - "Add text part" (lucide `plus`) and "Add file part" (lucide `paperclip`);
  - the accent notice with lucide `copy-check`.
  - A per-row pick token in a ref beside the row ids, not in the part. A pick or a switch replaces it, and a read
    applies only if its row still exists with the same token.
- `src/index.css` — `.parts-table`, `.parts-head`, `.parts-row`, `.part-kind`, `.part-file`, `.parts-add`,
  `.kv-note.copy`.
- `e2e/multipart.spec.ts`, `e2e/multipart-edit-failures.spec.ts`, `e2e/saved-requests.spec.ts` — locators changed:
  - `'Add field'` → `'Add text part'` (4) and `'Add file'` → `'Add file part'` (8, one more than research counted: one
    is in `saved-requests.spec.ts:209`);
  - the unscoped `'Remove'` → `/^Remove part \d+$/` for the clear-all loops, and `'Remove part 1'` (exact) for the
    `.first()` clicks.
  - The `part-file-` assertions are unchanged: all use `toContainText(<filename>)`.
- `e2e/multipart.spec.ts` — new scenario "a file read that finishes after the part was switched to Text and back is
  dropped". It uses the existing `holdReads` helper.
- `e2e/request-editors.spec.ts` — new scenario "a part switches between Text and File, discarding what the other kind
  held, and both kinds are sent":
  1. Text → File clears the value and shows "No file".
  2. Picking through `Part file 1` shows the name and size.
  3. File → Text gives an empty value and keeps the name.
  4. Text → File again, pick, and send with a second text part. The capture server receives the file part with its
     filename, type and bytes and the text part, and not the discarded value.
- `context/changes/request-editors/shot-phase5-multipart.png` — from a throwaway spec on the seeded test database
  (deleted after the run).

**Verification**

```
A4 — setInputFiles on the hidden input, before writing new scenarios:
$ npm run build && npx playwright test e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts e2e/saved-requests.spec.ts
  30 passed (20.3s)

Red run 1 — File → Text keeps the filename as the value:
  ✘  1 e2e/request-editors.spec.ts:149:5 › a part switches between Text and File, discarding what the other kind held, and both kinds are sent (5.2s)
    Error: expect(locator).toHaveValue(expected) failed
    Expected: ""
    Received: "parts-1796673624743.txt"
  1 failed

Red run 2 — token check removed (a read applies whenever its row exists):
  ✘  1 e2e/multipart.spec.ts:266:7 › the parts editor › a file read that finishes after the part was switched to Text and back is dropped (5.2s)
    Error: expect(locator).toHaveText(expected) failed
    Expected: "No file"
    Received: "switched.txt 8 B"
  1 failed
(both mutations reverted; rebuilt)

$ npm run build && npx playwright test e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts e2e/request-editors.spec.ts --repeat-each=3
  42 passed (31.1s)

$ npm run lint      → All matched files use the correct format; no warnings
$ npm run test:e2e
  164 passed (2.0m)
```

Observation: the screenshot shows the PART / KIND / VALUE head, the Text/File segments, two file boxes with the
filename, the size and "Choose file…", the add links and the copy notice, as card `zATfP` draws it. Sizes read KiB,
not the design's KB (plan, Out of scope).

PASS — the switch discards the other kind's content, files are picked through the hidden input, a stale read is
dropped, and the full suite passes.

**Drift:** decision — four, listed below (label for "Choose file…", no separator in the file text, pressed buttons
for Text/File, a scenario for the late read)
- decision — the plan said "Choose file…" is a button that opens the hidden input, with label-wrapping as the A4
  fallback → it is a `<label>` wrapping the input from the start, because that opens the picker without script and
  `setInputFiles` worked on the first run (A4 confirmed).
- decision — the plan said `part-file-{n}` reads "filename · size" → it reads "filename size" without the dot, as the
  design draws it; no assertion depends on the separator.
- decision — the Text/File control is a group of pressed buttons, where the plan said a `radiogroup`, for the
  arrow-key reason above.
- decision — the plan said the late-read guard has no scenario because the timing cannot be controlled → the existing
  `holdReads` helper controls it, so a scenario was added and shown red without the token.

## Phase 6 — screen 07 is matched, all gates are green, and the records are updated

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Changed**
- `context/changes/request-editors/shot-07-{query,headers-refused,form,multipart}.png` — one run of a throwaway spec
  (deleted after the run) on the seeded test database, against the final build, at a 1440 × 900 window. Each
  screenshot is filled with the design card's sample data.
- `context/foundation/roadmap.md`:
  - M3 slice 3's row reads "built 2026-12-08, in review" and names `request-editors`;
  - under M3's decisions, "Slice 3, decided 2026-12-07" records the live mark, the Text/File switch that discards,
    and the deferred Query notice (needs `withQuery` exported from `src/core`).
- `context/foundation/test-strategy.md` — confirmed: T1.2 and T1.3 cells and the `revised:` line from phases 2 and 4.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
tsc --noEmit: 0 errors
All matched files use the correct format. (no oxlint warnings)
 Test Files  20 passed (20)
      Tests  551 passed (551)
 Test Files  16 passed (16)
      Tests  449 passed (449)
  164 passed (2.0m)          (includes e2e/body-safety.spec.ts: no CSP violation recorded)

$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

Observation: the four screenshots against `design-07-request-editors.png`:
- the Query and Form tables, the refused `transfer-encoding` row with its notice, and the multipart table with
  Text/File segments and file boxes match cards `mF0Iq`, `p7Kcpp`, `pXvZs` and `zATfP`;
- they differ in the Query notice, which is deferred, and in sizes printed in KiB, which the plan puts out of scope;
- the author's judgement of alignment (M3 exit criterion 1) is pending.

PASS — all five gates and the byte search pass; the screenshots and both record updates are in place.

**Drift:** none

## Review fixes — review.md F1 and F2

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Changed**
- No source file. Two red runs for `senderOnly` in `src/renderer/request/header-check.ts` were made and reverted
  (F1). `cmp` with the copy taken before the mutation printed nothing, and the file is unchanged since phase 3.
- `context/changes/request-editors/progress.md` — phase 5's drift now starts on the `**Drift:**` line (F2).

**Verification**

```
Red run 1 — senderOnly forced to false (`senderOnly: false,` in place of `senderOnly(name)`):
     × refuses Transfer-Encoding, whatever the value, as a name the sender sets
     × refuses transfer-encoding, whatever the value, as a name the sender sets
     × refuses Keep-Alive, whatever the value, as a name the sender sets
     × refuses UPGRADE, whatever the value, as a name the sender sets
     × refuses expect, whatever the value, as a name the sender sets
AssertionError: expected [ { index: +0, …(3) } ] to deeply equal [ ObjectContaining{…} ]
-     "senderOnly": true,
+     "senderOnly": false,
      Failed Tests 5

Red run 2 — the `x-{name}` half of the probe removed (any name refused with value `x` is sender-only):
     × refuses a name with a space, not as a sender-only name
     × refuses a name with a colon, not as a sender-only name
-     "senderOnly": false,
+     "senderOnly": true,
      Tests  2 failed | 39 passed (41)

After restoring:
$ npx vitest run --project unit src/renderer/request/header-check.test.ts
      Tests  41 passed (41)

$ bash ~/.claude/skills/lz-review/scripts/diff-vs-plan.sh request-editors   (phase 5 line)
  Phase 5   done          command output present drift: decision — four, listed below (…)
```

PASS — both halves of the `senderOnly` probe go red when removed, at the `senderOnly` assertion; phase 5's drift is
readable on its line.

**Drift:** none

## Code review fixes — /code-review passes 1 and 2 (2026-12-08)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

Fixed, by author's choice ("yes" to fixing 1–5 and 7):

1. Pressing the kind a part already has dropped a running file read.
2. The `Content-Type` check passed the form's query rows to core.
3. A read finishing after the body type changed away from Multipart restored the old form.
4. A read finishing after a same-count form replacement landed in the loaded part.
5. After a failed read, the input kept the file.
7. On HEAD, the multipart `Content-Type` row was marked although Send refuses the body first.

Not fixed:
- 6 — one notice for several refused rows;
- 8 — the content type is not shown in the file box.

Both are recorded in `review.md`.

**Changed**
- `src/renderer/request/header-check.ts`:
  - the multipart `Content-Type` check is skipped when `sent.method` is `HEAD` (7);
  - the core probe is given `queryRows: []` (2).
- `src/renderer/request/parts-editor.tsx`:
  - `switchKind` returns when the kind is unchanged (1);
  - a `mounted` ref, set in an effect so StrictMode's remount sets it again, is part of `current()` (3);
  - new prop `replaced` (formIdentity). Row ids are regenerated and `picks` cleared when it changes, as well as when
    the count changes (4);
  - the file input's value is cleared on change, before the read (5).
- `src/renderer/request/body-editor.tsx` — passes `replaced` to `PartsEditor`.
- `src/renderer/request/header-check.test.ts` — 2 cases: HEAD with multipart and `Content-Type` → none marked; a
  query row with a lone surrogate → no throw, `Content-Type` still marked.
- `e2e/multipart.spec.ts` ("the parts editor") — 4 scenarios: pressing the kind a file part already has keeps a
  running read; a read after the body type changed to Text is dropped (type and URL kept); a read after opening a
  saved request with as many parts is dropped; after a failed read the file input holds nothing.

**Verification**

```
Red runs, each scenario or case written before its fix:
  ✘ pressing the kind a file part already has keeps a read that is still running
    Expected substring: "same-kind.txt"   Received string: "No file"
  ✘ a file read that finishes after the body type changed away from Multipart is dropped
    expect(locator).toHaveAttribute: Expected: "true"   Received: "false"   (the Text body type button)
  ✘ a file read that finishes after a saved request with as many parts was opened is dropped
    expect(locator).toHaveCount: Expected: 0   Received: 1   (part-file-1)
  ✘ after a failed read the file input holds nothing, so the same file can be picked again
    Expected: ""   Received: "C:\\fakepath\\again.txt"
  × does not mark a multipart Content-Type on HEAD, where Send refuses the body instead
    AssertionError: expected [ { index: +0, …(3) } ] to deeply equal []

Not red: "does not throw for a query row with a lone surrogate" passed before the fix. In buildWireRequest the
multipart Content-Type refusal (wire.ts:181) is thrown before the query rows are encoded (wire.ts:208), and the probe
always carries a Content-Type row and a part, so the URIError in finding 2 is not reachable with the current core. The
`queryRows: []` change and the case are kept so the check does not depend on that order.

After the fixes:
$ npx vitest run --project unit src/renderer/request/header-check.test.ts
      Tests  43 passed (43)
$ npm run build && npx playwright test e2e/multipart.spec.ts e2e/multipart-edit-failures.spec.ts e2e/request-editors.spec.ts --repeat-each=3
  54 passed (34.4s)
$ npm run typecheck   → 0 errors
$ npm run lint        → All matched files use the correct format; no warnings
$ npm run test:unit   → Tests 553 passed (553)
$ npm run test:e2e    → 168 passed (2.0m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support   → no output
(npm run test:integration not re-run: no file under src/core, src/server or test-support changed)
```

PASS — each fixed behaviour has a scenario or case that failed before its fix and passes after. Finding 2 was
hardened without a red run, for the reason above.

**Drift:** decision — two scenario corrections, made before the fixes:
- "the same file can be picked again" was first written after a successful pick and passed unfixed, because a
  successful pick remounts the input through its key. It was rewritten around a failed read, the case the review
  named.
- The red run for finding 4 first stopped on a missing `Part value 1`. The assertions were reordered so it fails on
  `part-file-1`'s count.
