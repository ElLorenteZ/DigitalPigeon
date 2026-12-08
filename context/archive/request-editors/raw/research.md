---
change_id: request-editors
produced-by: lz-research
questions: 5
updated: 2026-12-06
---

# Research: query, headers, form and multipart editors

## Questions asked
1. Where do `RequestForm`, `BodyEditor`, `RowsEditor` and `PartsEditor` live, what do they depend on, and what does
   moving them together out of `app.tsx` take? — **answered**
2. How is a header refused today, and can the renderer tell which row is refused? — **answered**
3. What does the Multipart editor do today (part kind, file picking, file shown)? — **answered**
4. Which e2e locators depend on these editors? — **answered**
5. What does screen 07 draw, and does screen 11 draw a state for these editors? — **answered** (Pencil MCP)

## Findings

### 1. The four components and what moving them takes

**Answer:** All four, plus `BodyTypePicker`, `BODY_TYPES` and `bodyOfType`, sit in `app.tsx` between lines 1843 and
2580. They depend on four helpers that `App` and the response views also use (`errorText`, `sizeText`,
`noFilePicked`, the `Row` type), so moving the editors needs those helpers either moved to a shared module or
imported back from `app.tsx`. Nothing under `src/renderer/` imports from `app.tsx` today.

**Evidence**
- `src/renderer/app.tsx:1843-1886` — `RowsEditor({label, rows, onChange})`: a `<fieldset>` with `<legend>{label}</legend>`,
  per row two inputs labelled `` `${label} name ${n}` `` / `` `${label} value ${n}` ``, a "Remove" button, and
  "Add {label.toLowerCase()}". Used for Query (`:2547`, label "Query"), Headers (`:2559`, "Header") and the Form body
  (`:1965`, "Form field").
- `src/renderer/app.tsx:1888-1943` — `BODY_TYPES`, `bodyOfType`, `BodyTypePicker`. `BODY_TYPES` is also read by
  `RequestForm`'s tab counts (`:2497`).
- `src/renderer/app.tsx:1945-1986` — `BodyEditor`: `BodyTextEditor` for JSON/XML/Text, `RowsEditor` for Form,
  `PartsEditor` for Multipart.
- `src/renderer/app.tsx:1977-2141` — `sizeText`, `nextPartRowId` (module-level counter) and `PartsEditor`.
- `src/renderer/app.tsx:2465-2580` — `RequestForm`: `RequestBar`, the `notice` slot, the tab row with counts, three
  `role="tabpanel"` panels kept mounted while hidden.
- Shared helpers, by line of use (text search): `sizeText` `:1981, 2097, 2702 (PartsList), 3323 (CompletionView)`;
  `errorText` `:125` and 30+ uses across `App`, `PartsEditor` (`:2042`) and the response views; `noFilePicked`
  `:103`, used by `requestOf` (`:119`, App) and `PartsEditor` (`:2095`); `type Row` `:89`, also used by `HeaderTable`
  (`:3426`); `requestOf` `:107`, used only in `App`.
- `grep "from './app'\|from '../app'" src/renderer` — no match: the files under `src/renderer/request/` import
  nothing from `app.tsx`.

**Verified by:** reading; text search for each symbol. **Confidence:** high.

### 2. Refused headers

**Answer:** A header is refused only when the request is built, in `src/core/wire.ts`, and the refusal reaches the
user after Send as one message in the response area ("Not sent: Invalid header "X": …"). Nothing marks the row. The
check is a pure function, `checkedHeaderValue(name, value)`, exported from `src/core/wire.ts`, which the renderer
already imports from (`buildWireRequest`, for curl).

**Evidence**
- `src/core/wire.ts:44-52` — `InvalidHeaderError(header, reason)`.
- `src/core/wire.ts:54-98` — `checkedHeaderValue`: refuses a name that is not an RFC 9110 token, a value with
  characters outside printable ASCII and tab, the names `transfer-encoding`, `keep-alive`, `upgrade`, `expect`
  (`REFUSED_NAMES`, not exported, `:65-70`), and a `Connection` value that is not a token list.
- `src/core/wire.ts:172-183` — `buildWireRequest` checks every header row, then refuses a typed `Content-Type` with a
  multipart body (`InvalidBodyError`, also a header-row cause).
- `src/core/wire.ts:161, 185-196` — `host`, `connection`, `content-length` are managed: a typed `Host` is kept,
  `Content-Length` is replaced, neither is refused.
- `src/server/ipc.ts:226-237` — both errors become `{kind: 'invalid-input', message}`.
- `src/renderer/app.tsx:2942-2950` — `ResultView` shows "Not sent: {message}" for an error result.
- `src/renderer/app.tsx:66, 1580` — the renderer imports `buildWireRequest` from `../core/wire` for Copy as curl.
- `src/core/curl.ts:67` — curl uses `checkedHeaderValue` too.
- e2e: no scenario sends a refused header (text search for "Invalid header", "cannot send this header",
  "Transfer-Encoding" in `e2e/`: none). Unit: `src/core/wire.test.ts:249` and neighbours.

**Verified by:** reading; text search. **Confidence:** high.

### 3. The Multipart editor today

**Answer:** A part's kind is fixed when it is added ("Add field" or "Add file"); there is no switch between Text and
File. A file part shows a native `<input type="file">` and a line "filename · content type · size", or "No file".
Rows keep ids outside React state so a file read finishing late lands in its own row.

**Evidence**
- `src/renderer/app.tsx:1988-1993` — row ids in a module-level counter, with the reason (code review, 1 and 7).
- `src/renderer/app.tsx:2029-2057` — `pick` reads the whole file, on failure leaves the part with no file and an
  error `role="alert"` beside the input.
- `src/renderer/app.tsx:2088-2107` — file input `aria-label="Part file {n}"`, keyed by filename and size so an Edit
  gives a fresh input; `data-testid="part-file-{n}"` text.
- `src/renderer/app.tsx:2122-2139` — "Add field" adds `{kind: 'field'}`, "Add file" adds an empty file part.
- `sizeText` (`:1977-1981`) prints KiB/MiB; the design prints "48.2 KB".
- `context/archive/multipart-with-file-copies/record.md` §3 — editing a part's content type or bytes and per-part
  headers were out of scope then; nothing decided a kind switch.

**Verified by:** reading. **Confidence:** high.

### 4. e2e locators on these editors

**Answer:** The header and part locators carry most of the weight; the Query editor has no e2e use at all.

**Evidence** (text search over `e2e/*.ts`, occurrences in files)
- `Header name` 16 in 8, `Header value` 15 in 7, `Add header` 11 in 9.
- `Part name` 13 in 3, `Part value` 6 in 2, `Part file` 8 in 3 (used with `setInputFiles`), `part-file-` 10 in 3,
  `'Add field'` 4 in 2 and `'Add file'` 7 in 3 (multipart buttons).
- `Form field name` 2 in 1, `Form field value` 3 in 1, `Add form field` 1 in 1.
- `'Remove'` 7 in 4 files, unscoped and often `.first()` (`edit-and-export.spec.ts:64`,
  `multipart-edit-failures.spec.ts:47-48`, `multipart.spec.ts:214, 253, 277`, `panel-actions.spec.ts:104`).
- `Query name`, `Query value`, `Add query`: 0. Query rows appear in e2e only as data passed to stored requests
  (`request-header.spec.ts:582`, `body-editor.spec.ts:78`).
- `getByRole('group', {name: 'Body type'})` `shell.spec.ts:122, 130`, `support.ts:348`.

**Verified by:** text search. **Confidence:** high for literal locators; a locator built from a variable would be
missed.

### 5. What the design draws

**Answer** (Pencil, `~/Documents/digital-pigeon.pen`, screen 07 `aijGu`; export
`context/changes/request-editors/design-07-request-editors.png`). Four cards, each with the tab row on top:
- **Query parameters** (`mF0Iq`): head "NAME / VALUE"; rows of two dark cells (name in accent `#3DD6B5`, value
  bright) and an `x` icon (lucide `x`, faint) to remove; link "+ Add parameter" (lucide `plus`, accent); a faint
  notice with a `link` icon: "Sent as the URL's query string, in this order: /api/orders?page=2&size=50&sort=createdAt%2Cdesc".
- **Headers, with a refused one** (`p7Kcpp`): same table; the `transfer-encoding` row has both cells outlined red
  (`#F87171`) and the name in red; "+ Add header"; an error-tinted notice with a `ban` icon: "Not sent:
  transfer-encoding is set by the sender, not typed. Remove it to send — nothing was recorded."
- **Form, URL-encoded** (`pXvZs`): the body type segment on the tab row; same table; "+ Add field"; faint notice:
  "Sent with content-type: application/x-www-form-urlencoded unless a header sets another."
- **Multipart, with a file** (`zATfP`): head "PART / KIND / VALUE"; per part a name cell, a Text/File segment, then
  either the text value or a file box (`file-text` icon, filename, size "48.2 KB", button "Choose file…") and `x`;
  links "Add text part" and "Add file part"; accent notice with `copy-check`: "A copy of each file is stored with the
  call when it is sent, so a replay sends the same bytes after the file is gone from disk."
- Screen 11 (`d7Mff`) has no card for these editors (its cards: folder delete, rename refused, status filter,
  template, call outside environment, server down, database not configured, no saved requests, detected environment).

**Verified by:** Pencil `Get` over `aijGu` and `d7Mff`; icon nodes read for their lucide names. **Confidence:** high
for content, colours and icons; spacing read only as widths.

## What the code does not say

- **The query notice needs the composed query.** The notice prints the URL's path and the encoded query in send order.
  The composition is `withQuery` (`src/core/wire.ts:213-224`), not exported; `buildWireRequest` needs a full URL
  (`new URL(url)`, `:187`), which a path without an environment does not have.
- **When the refused-row mark appears is not drawn.** The notice starts "Not sent: … nothing was recorded", which
  reads as after a Send; the row's red outline could be shown while typing, since `checkedHeaderValue` is pure. The
  design shows one state only.
- **Refusals that are not about one row.** A typed `Content-Type` with a multipart body is refused
  (`wire.ts:176-183`) and names a header row; a bad `Connection` list names the row; a non-ASCII value in any row.
  The design draws only the refused-name case.
- **Rows are not keyed.** `RowsEditor` keys rows by index (`:1861`); removing a middle row moves focus and input state
  to the next row. Not a visible defect today, since the inputs are controlled.
- **`nextPartRowId` is module state.** Moving `PartsEditor` keeps the counter working only if it moves with it, in
  one module.

## Surprises

1. **The Text/File switch is new behaviour.** The app fixes a part's kind when it is added; screen 07 draws a Text/File
   segment on every part. By the M3 rule it is a decision for the author.
2. **The refused-header row mark is new behaviour.** Today the refusal is a message after Send; nothing in the form
   knows which row it is. The row mark and the notice under the table are the roadmap's slice outcome, but whether
   they show before Send is not drawn.
3. **The query notice is new behaviour.** No view shows the composed query today; the form and the design's notice
   both need it.
4. **Button names change in the design.** "Add query" → "Add parameter" (0 e2e uses); "Add form field" → "Add field"
   (1 use), which collides with the multipart "Add field" today (4 uses); multipart "Add field" / "Add file" →
   "Add text part" / "Add file part" (11 uses); "Remove" text → an `x` icon (7 unscoped uses).
5. **The Query editor has no e2e coverage.** Not one scenario fills a query row in the browser.
6. **The design drops the file's content type** from the file box (name and size only) and prints sizes in KB; the
   app prints "· content type ·" and KiB, and `part-file-{n}` text is asserted 10 times.

## Prior art found

- `context/archive/body-code-editor/record.md` §1 and §5 — `RequestForm`, `BodyEditor`, `RowsEditor`, `PartsEditor`
  must move together to avoid a circular import; still holds (all four sit in `app.tsx`).
- `context/archive/request-header-bar/record.md` §4 — `getByLabel` matches label substrings; any new label containing
  "URL", "Header name" and so on can widen an existing locator.
- `context/archive/multipart-with-file-copies/record.md` §1, §3 — files are read whole in the renderer and the record
  is the copy; editing a part's content type and per-part headers were left out. No decision on a kind switch.
- `context/archive/send-and-record/record.md:93` — a typed `Host`'s case and a typed `Connection` on HEAD are not
  honoured; managed headers are not refused.

## Unanswered

- **Whether the refused-row mark shows live or after a failed Send**, and whether it covers every `checkedHeaderValue`
  refusal or only the four refused names. Needs the author.
- **Whether a part's kind can switch** (Text/File), and what a switch does to a typed value or a picked file. Needs
  the author.
- **Whether the query notice is built**, and what it shows for a path URL with no environment selected.
- **The design's "Choose file…" button** in place of a native file input: whether `setInputFiles` on `Part file {n}`
  still works with a visually hidden input was not checked (a Playwright behaviour, settled by running it).
