---
change_id: request-header-bar
produced-by: lz-e2e
plan: plan.md
updated: 2026-12-06
---

# Progress: Restyle the request header — save bar, request bar with coloured URL, and the Edit banner

## Routing

Each phase mixes pure logic with wiring and browser-level risk. lz-tdd took the pure functions the plan names as
test-first (`urlRuns` in phase 1, `changedParts` in phase 2); the rest of each phase goes to its sibling:

- Phases 1 and 2: the bars, their state wiring and CSS → lz-build; the new scenarios in `e2e/request-header.spec.ts`
  → lz-e2e (the plan's executor lines).
- Phase 3 (Edit banner, not-sent panel, result origin) → lz-e2e for the scenarios (T2.9, T2.10: a flow across
  views), lz-build for the state wiring. No pure function to specify first.
- Phase 4 (template and detected-environment notices) → lz-e2e and lz-build, for the same reason. The notice texts
  are template strings; a test-first loop would restate them.
- Phase 5 (screenshots, gates, records) → lz-build.

## Phase 1 — The request bar matches screen 01: one field with method and coloured URL, curl and Send with icons

- **Executor:** lz-tdd (`urlRuns`) → routed to lz-build and lz-e2e for the bar
- **Status:** in-progress
- **Started:** 2026-12-06
- **Finished:** —

**Changed**
- `src/renderer/request/form-state.ts` — new: `urlRuns(url, environment)` → `{base?, path, query?}`. The base is the
  selected environment's `baseUrl` without trailing slashes, only before a path (`isPath`, `src/core/url.ts:30`); the
  query runs from the first `?` to the end.
- `src/renderer/request/form-state.test.ts` — new: 10 `urlRuns` cases (plan's list: full URL, path with and without
  an environment, query, `?` in the path only, empty, trailing `/` in `baseUrl`; plus a base with its own path, a
  fragment after the query, and text that is neither a path nor a full URL).

**Red** (stub returning `{ path: url }`)

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts
     × a full URL with a query
     × a path is drawn after the environment's base, without its trailing slash
     × a path with a query, under an environment
     × a base with a path of its own
     × the query runs from the first ? to the end, fragment included
     × a lone ? is a query
      Tests  6 failed | 4 passed (10)
```

Each failure is an assertion on the runs (no base, no query), not an import or setup error. The 4 that passed on the
stub assert that no base is drawn (empty, a full URL, a path with no environment, neither path nor URL); the stub
draws no base, so they pass on it by design.

**Green**

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts
      Tests  10 passed (10)
```

PASS (`urlRuns` only) — the rest of the phase's verification (the bar, e2e, CSP run, screenshot) has not run.

**Drift:** none

## Phase 2 — The save bar matches screens 06 and 10, with "Unsaved changes · <parts>"

- **Executor:** lz-tdd (`changedParts`) → routed to lz-build and lz-e2e for the bar and state
- **Status:** in-progress
- **Started:** 2026-12-06
- **Finished:** —

**Changed**
- `src/renderer/request/form-state.ts` — `Baseline`, `Current`, `Part`, and `changedParts(baseline, current)`:
  parts in the order name, folder, method, URL, query, headers, body. Name compared trimmed (the store trims,
  `src/core/saved-request-store.ts:96-99`); folder only when `folderChosen` and different; no body and a None body
  are the same; a file part compares name, filename, content type, then bytes by length and contents (revision 3,
  Q2). Rows compare by position.
- `src/renderer/request/form-state.test.ts` — 14 `changedParts` cases.

**Red** (stub returning `[]`)

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts
     × names name alone when only it changed
     × names method alone when only it changed
     × names URL alone when only it changed
     × names query alone when only it changed
     × names headers alone when only it changed
     × names body alone when only it changed
     × names several parts in the order the bar reads
     × names the folder only when it was chosen and differs
     × names the body when its type changes and the text stays
     × compares file parts by their bytes
      Tests  10 failed | 14 passed (24)
```

Every failure is an assertion on the returned parts. The 4 `changedParts` cases that passed on the stub expect `[]`
(the form as saved, a value typed back, a padded name, no body against None); they are the cases where the marker
must stay hidden.

**Green, then refactor** (`samePart` narrowed on `kind` instead of casts; no test edited)

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts
 Test Files  1 passed (1)
      Tests  24 passed (24)
$ npm run typecheck
(no errors)
$ npm run lint
Finished in 159ms on 115 files using 14 threads.
```

PASS (`changedParts` only) — the save bar, baseline wiring and scenarios have not run.

**Drift:** decision — the plan listed "body type switch with the same text" without an expected value → it counts as
a body change, because Save stores the type. decision — "no body" and a None body read as the same, a case the plan
did not list: a saved request may hold no `body` (`RequestFormSchema`, `src/shared/ipc-contract.ts:88-97`) while the
form shows None.

## Phase 1 — The request bar matches screen 01: one field with method and coloured URL, curl and Send with icons

- **Executor:** lz-build (the bar); the new dimmed-base scenario → lz-e2e
- **Status:** in-progress
- **Started:** 2026-12-06
- **Finished:** —

**Changed**
- `package.json`, `package-lock.json` — `lucide-react` 1.88.0, pinned exactly.
- `src/renderer/request/request-bar.tsx` — new `RequestBar`: Method select (`data-method` colours it), the
  environment's base drawn `aria-hidden` before a path, the URL input with transparent text over an `aria-hidden`
  copy drawing the path and query runs (`urlRuns`), its `scrollLeft` copied on scroll, select and key-up and after
  each render; curl button with the `Terminal` icon; Send with the `Send` icon; Cancel while in flight.
- `src/renderer/app.tsx` — `RequestForm` renders `RequestBar` in place of its inline bar and takes `environment`;
  `App` passes the environment the select shows.
- `src/index.css` — method colours by `data-method`; `.url-base`, `.url-box`, `.url-mirror`, `.url-path`,
  `.url-query`, `.icon-button`.
- `context/foundation/tech-stack.md` — Icons row for lucide-react.
- `context/changes/request-header-bar/shot-phase1-path.png`, `shot-phase1-long-end.png`,
  `shot-phase1-long-selected.png`, `design-01-request-bar.png` — screenshots from a throwaway spec run through
  `launchWithTestDatabase()` (deleted after), and the design's bar exported from Pencil (`SNYgP`).

**Verification**

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts
      Tests  24 passed (24)
$ npm run build && npx playwright test e2e/shell.spec.ts e2e/environments.spec.ts e2e/edit-and-export.spec.ts
  17 passed (6.9s)
$ npm run test:e2e
  137 passed (1.8m)
$ npm run test:unit
      Tests  486 passed (486)
$ npm run typecheck
(no errors)
$ npm run lint
exit 0
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output)
```

First run of the three specs: 9 failed, `getByLabel('URL') resolved to 2 elements` — the curl button's
`aria-label="Copy as curl"` matched too, because `getByLabel` matches "url" inside "curl". Fixed in the phase: the
name comes from the button's content (visible "curl", `sr-only` "Copy as "), so no label holds "url".

A1 (mirror alignment): with a 230-character URL and End pressed, `scrollLeft` read 1512 on the input and 1512 on the
copy; `shot-phase1-long-end.png` and `shot-phase1-long-selected.png` show the runs aligned with the selection. A1
holds; the fallback was not needed. A2 (lucide-react and the CSP): the full run, including `body-safety.spec.ts`,
passed with CSP violations recorded.

Against `design-01-request-bar.png`: same layout, colours and runs. Remaining difference: the method select shows the
browser's own arrow, not the design's chevron icon.

PARTIAL — the bar is built and every existing spec passes; the plan's new scenario in `e2e/request-header.spec.ts`
(dimmed base follows the select, gone for a full URL, shown red with the prefix removed) has not been written. Routed
to lz-e2e (T2.5 covers composition; this is display only, observable in a browser).

**Drift:** decision — the plan kept the curl button's name through `aria-label="Copy as curl"` → the name comes from
content (`sr-only` "Copy as " + "curl"), because a label containing "curl" also matches `getByLabel('URL')`, which 95
spec uses rely on.

## Phase 2 — The save bar matches screens 06 and 10, with "Unsaved changes · <parts>"

- **Executor:** lz-build (the bar and the baseline); the new scenarios → lz-e2e
- **Status:** in-progress
- **Started:** 2026-12-06
- **Finished:** —

**Changed**
- `src/renderer/request/save-bar.tsx` — new `SaveBar` replacing `SavedRequestBar` (removed from `app.tsx`): bookmark
  icon (accent while linked, faint otherwise), folder select with a folder or inbox icon, "/", the name field
  (placeholder "Name this request to save it"), "Unsaved changes · <parts>" (`data-testid="unsaved-changes"`), New,
  Save as new and Save with icons (Save's icon accent while something is unsaved). `saved-request-link` keeps its
  text "Editing saved request: <name>" as `sr-only` text. The error renders below the row.
- `src/renderer/app.tsx` — `baseline` state: set in `openSaved` from the same `savedRequest` as the form (Q4); set
  after a save for the same `formIdentity` from the store's `done.name`, the submitted request and the folder that
  was saved (the submitted one when the folder was sent, the previous baseline's otherwise); cleared in `editCall`,
  `openTemplate` and `newForm`. The name field takes `done.name` only when it still holds the submitted name
  (`savedNameRef`, Q3). The bar shows `changedParts(baseline, {name, folderId, folderChosen, request:
  requestOf(form)})` while the form is linked.
- `src/index.css` — save bar rules replace the old `.saved-bar` ones and `[data-testid='saved-request-link']`.
- `shot-phase2-new.png`, `shot-phase2-saved.png`, `shot-phase2-unsaved.png`, `design-06-save-bar.png` — throwaway
  spec through `launchWithTestDatabase()` (deleted), and the design's bar exported from Pencil (`k76lf`).

**Verification**

```
$ npm run build && npx playwright test e2e/saved-requests.spec.ts e2e/search.spec.ts
  30 passed (30.0s)
$ npm run test:e2e
  137 passed (1.8m)
$ npm run test:unit
      Tests  486 passed (486)
$ npm run typecheck
(no errors)
$ npm run lint
exit 0
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output)
```

The throwaway spec saved a request, chose JSON and typed a body: `unsaved-changes` read "Unsaved changes · body".
The first screenshot showed the row wrapped onto two lines at the test window's width (about 710 px; the design
draws 1052 px): a wrapping flex row wraps before it shrinks. The row no longer wraps, the name field shrinks
(`flex: 0 1 260px`, `min-width: 80px`), and the error moved below the row; bar height 30 px after.

Against `design-06-save-bar.png`: same order, icons and colours. Remaining differences: at 710 px the name is
clipped; the exported design shows outlines around the folder select and the name field that the app does not draw
(not checked against the design's node properties).

PARTIAL — the bar and baseline are built and every existing spec passes; the plan's new scenarios (open → no marker,
body edit → marker, Save clears it, URL typed back, padded name, folder changed back, Edit copy shows no marker), each
shown red, have not been written. Routed to lz-e2e.

**Drift:**
- decision — the plan compares "on the `RequestForm` shape" → the current side is `requestOf(form)` (`app.tsx:91`),
  because Save stores that: a nameless row or an unpicked file part is not saved, so it is not an unsaved change.
- decision — Save's icon is accent only while something is unsaved: screen 06 (unsaved) draws it accent and screen 10
  (nothing unsaved) muted; the plan did not say.

## Phase 1 — The request bar matches screen 01: one field with method and coloured URL, curl and Send with icons

- **Executor:** lz-e2e (the dimmed-base scenario)
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Risk:** a path is drawn after the wrong environment's base (or none) after the select changes, so the user reads a
different address from the one Send will use. Only the rendered bar shows which base is drawn next to the field;
`urlRuns` (unit) decides the runs, the wiring from the select to the bar is what this checks. T2.5 covers what is sent.

**Changed**
- `e2e/request-header.spec.ts` — new; scenario "the dimmed base before a path is the selected environment's, follows
  a switch, and is not drawn for a full URL": two environments added through the editor, alpha selected → base
  `http://alpha.test/api` and the field still holds only the path; beta → `http://beta.test`; a full URL → no base;
  a path under All → no base.
- `src/renderer/request/request-bar.tsx` — `data-testid="url-base"` on the dimmed base: it is `aria-hidden`, so it has
  no role or name to select by.

**Red** (mutation: the base never drawn; rebuilt, run, restored)

```
  ✘  1 e2e/request-header.spec.ts:78:5 › the dimmed base before a path is the selected environment's, follows a switch, and is not drawn for a full URL
    Error: expect(locator).toHaveText(expected) failed
    Expected: "http://alpha.test/api"
    Error: element(s) not found
```

**Verification** (with phase 2's scenarios, same file)

```
$ npm run build && npx playwright test e2e/request-header.spec.ts --repeat-each=3
  15 passed (6.8s)
$ npm run test:e2e
  142 passed (1.9m)
$ npm run test:unit
      Tests  486 passed (486)
$ npm run typecheck
(no errors)
$ npm run lint
All matched files use the correct format.
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output)
```

PASS — with the lz-tdd and lz-build entries above, every item of phase 1's verification has run: `urlRuns` unit
cases, the three named specs, the new scenario shown red and run 3 times, the full run with CSP violations recorded,
and the screenshot against screen 01.

**Drift:** decision — `METHODS` import removed from `app.tsx` (unused since the bar moved to `request-bar.tsx`;
oxlint warning).

## Phase 2 — The save bar matches screens 06 and 10, with "Unsaved changes · <parts>"

- **Executor:** lz-e2e (the marker scenarios)
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Risk:** the marker is wrong for the form on screen — shown for a request just opened or just saved, missing after an
edit, kept after an Edit replaced the form — so the user saves needlessly or loses changes they thought were saved.
The comparison rules are unit cases (`changedParts`); the scenarios check where the baseline is set and cleared.

**Changed** — `e2e/request-header.spec.ts`, four scenarios:
- "a saved request opens with nothing unsaved; an edit is named until Save": save, New, open → no marker (Q4); JSON
  body typed → "Unsaved changes · body"; URL changed → "Unsaved changes · URL, body"; Save → no marker.
- "a name saved with spaces around it shows as stored, with nothing unsaved": `  Padded  ` saved → field `Padded`
  (Q3), no marker.
- "a folder chosen for a saved request is named until the folder it is in is chosen again": folder added, request
  saved in No folder, folder chosen → "Unsaved changes · folder", No folder again → no marker (R4).
- "Edit of a call shows nothing unsaved, even after a saved request with changes": a saved request with a changed URL
  is sent, the call opened and Edit pressed → no link, no marker.

**Red** (one mutation at a time; rebuilt, run, restored; source checked after)

| Mutation | Red scenario and assertion |
|---|---|
| `openSaved` sets the baseline name to `""` | opens with nothing unsaved — `toHaveCount(0)` Received 1, line 114 |
| baseline not set after a save | opens with nothing unsaved — `toHaveCount(0)` Received 1, line 123 (after Save) |
| marker never computed (`false && baseline`) | opens with nothing unsaved — "Unsaved changes · body" not found, line 118 |
| name field not set to `done.name` | spaces around it — Expected "Padded", Received "  Padded  ", line 130 |
| `folderChosen: false` passed to `changedParts` | folder chosen — "Unsaved changes · folder" not found, line 144 |
| `formLink &&` guard removed and Edit's `setBaseline(null)` removed together | Edit of a call — `toHaveCount(0)` Received 1, line 165 |

The last row: removing the guard alone left the scenario green (Edit's own clear still ran), and removing Edit's clear
alone leaves it green (the guard hides the stale baseline). The scenario protects the pair; each half alone is not
detected.

**Verification** — the run in phase 1's entry above (`--repeat-each=3`: 15 passed; full suite 142 passed).

PASS — the save bar's verification has run: `changedParts` unit cases (lz-tdd entry), the named specs and the full
suite (lz-build entry), and the new scenarios, each shown red and run 3 times.

**Routed:** "edit the URL then type it back → marker gone" (plan phase 2) → lz-tdd, already covered by the unit case
"names nothing once a changed value is typed back"; in the browser it would exercise the same wiring as the body edit.

**Drift:** decision — "an Edit copy shows no marker" written as one scenario that the guard and Edit's clear protect
together; see the last red row.

## Phase 3 — Edit of a call shows the banner, "Open the call" and "Not sent yet"

- **Executor:** lz-build (state wiring, banner, panel, chip); the new scenarios → lz-e2e (T2.9, T2.10)
- **Status:** in-progress
- **Started:** 2026-12-06
- **Finished:** —

**Changed**
- `src/renderer/request/form-origin.tsx` — new: `CallOrigin` (`sendId`, method, path, status, `sentAt`, `seq`);
  `pathOf` (pathname and search of a URL that parses, the URL as recorded otherwise); `statusOf` (response status
  code; otherwise the completion's error code; otherwise "in flight" or "interrupted"); `callOrigin`; `EditBanner`
  (screen 10 `l9AThI`: "Editing a copy of call #<shortId> · METHOD path · status · time", the explanation, "Open the
  call"); `NotSentPanel` (`nGuQL`).
- `src/renderer/app.tsx`:
  - `origin` state and `originSeq` ref. `editCall(send, completion, state)` sets the origin with the next sequence
    number, clears `result` and the picked response. `newForm`, `openSaved` and `openTemplate` clear the origin.
    Both callers pass the call's completion and state (call panel; `editFromResults`).
  - `run(invoke, from)` records `resultFrom` when it starts: `{form: formIdentity}` for Send, `{replay: seq}` for
    Replay (revision 3, Q1). `notSent` is true for an Edit copy until `resultFrom` is the current form identity or a
    replay with a later sequence than the Edit; then the panel replaces `ResultView`.
  - The banner renders above the save bar while the origin is a call; "Open the call" calls `openCall(sendId)`.
- `src/renderer/request/save-bar.tsx` — `unlinkedCopy` prop: the chip "not linked to a saved request" with the
  `Unlink` icon (screen 10 `WyZaH`, revision 2, R2).
- `src/index.css` — `.unlinked`, `.edit-banner`, `.not-sent` (a surface card with the icon in a circle).
- `shot-phase3-edit-copy.png`, `design-10-main.png` — the workspace for an Edit copy from a throwaway spec through
  `launchWithTestDatabase()` (deleted), and screen 10's main column exported from Pencil (`ZsmE4`).

**Verification**

```
$ npm run build && npx playwright test e2e/edit-and-export.spec.ts e2e/search.spec.ts e2e/request-header.spec.ts
  16 passed (21.3s)
$ npm run test:e2e
  142 passed (1.8m)
$ npm run test:unit
      Tests  486 passed (486)
$ npm run typecheck
(no errors)
$ npm run lint
exit 0
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output)
```

The full run was taken before the `.not-sent` card styling (CSS only); the three named specs, unit, typecheck and
lint ran after it. No existing spec read the previous response after an Edit (the plan's risk): the full run passed
with Edit clearing `result`.

Against `design-10-main.png`: banner, save bar with the unlinked chip, request bar and "Not sent yet" in the same
order and wording. Remaining differences: the app also shows "← Back to the call" above the banner (out of scope,
slice 5); the design's "Response" heading above the panel is slice 4's response area; the name field is clipped at
the test window's width; the call id is 6+4 characters (plan decision).

PARTIAL — the plan's new scenarios (banner with id, method, path, status; Send replaces the panel and keeps the
banner; New removes it; "Open the call" from a copy made from search results; a second Edit while the first loads;
the unlinked chip; a send held in flight during Edit keeps "Not sent yet"; a call with no response shows its state;
a Replay after the Edit shows its response and keeps the banner), each shown red, have not been written. Routed to
lz-e2e.

**Drift:** decision — the plan's status slot reuses "the state as the call record words it (`stateText`)" →
"in flight" and "interrupted": `stateText` reads "Interrupted: no response was recorded", too long for the banner
line.

## Phase 4 — A template names its source; a detected environment is announced

- **Executor:** lz-build (state wiring, notices); the new scenarios → lz-e2e
- **Status:** in-progress
- **Started:** 2026-12-06
- **Finished:** —

**Changed**
- `src/renderer/request/form-origin.tsx` — `TemplateOrigin` (source name, directory, method, path); `templateTrail`
  joins them with " / ", leaving out empty parts (R8); `TemplateNotice` (screen 11 `Sso3t`, `FolderTree` icon, info
  tint) and `DetectedNotice` (`AXPRb`, `Crosshair` icon, accent tint), with the cards' texts.
- `src/renderer/app.tsx`:
  - `openTemplate` sets the origin from the `templateSources` listing with the template's id; when the listing is not
    there, from the template's name only (A3).
  - `detected` state: set in `followDetected` to the environment's name just before it moves the select; cleared when
    a Send or Replay starts (`run`), in `editCall`, `openSaved`, `openTemplate`, `newForm`, and in the Environment
    select's own `onChange` — not in `chooseEnvironment`, which `followDetected` calls (R5).
  - `RequestForm` takes a `notice` slot rendered under the request bar; `App` fills it with the template notice and
    the detected notice.
- `src/index.css` — `.form-notice`, `.info`, `.detected`.
- `shot-phase4-template.png`, `shot-phase4-detected.png` — throwaway spec through `launchWithTestDatabase()`
  (deleted): an OpenAPI spec imported and `POST /orders` opened → "From Orders API / orders / POST /orders"; New → no
  notice; a full URL under a "staging" environment sent → "Recorded under staging · selector moved to staging".

**Verification**

```
$ npm run build && npx playwright test e2e/templates.spec.ts e2e/environment-history.spec.ts e2e/request-header.spec.ts e2e/environments.spec.ts
  24 passed (12.2s)
$ npm run test:e2e
  142 passed (1.9m)
$ npm run test:unit
      Tests  486 passed (486)
$ npm run typecheck
(no errors)
$ npm run lint
exit 0
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output)
```

`environments.spec.ts` was added to the plan's command because the detected notice is set where that spec's "a full URL
under an environment moves the select" scenario runs.

Against screen 11 (`Sso3t`, `AXPRb`): same wording, icons and tints. The cards draw the notice under a compact
request bar; in the app it sits under the request bar and above the tab row.

PARTIAL — the plan's new scenarios (template notice and its removal by New; detected notice and its removal by a
select change), each shown red, have not been written. Routed to lz-e2e.

**Drift:** decision — the detected notice is also cleared when a Replay starts: `run` is shared by Send and Replay,
and the plan's "the next send" did not separate them; a replay records its own environment.

## Phase 3 — Edit of a call shows the banner, "Open the call" and "Not sent yet"

- **Executor:** lz-e2e (scenarios)
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Risks** (T2.9, T2.10: what is on screen after an action across views):
- The copy shows a response that is not its own — an earlier send still in flight, or nothing marking that the copy
  is unsent — so the user reads an old status as the copy's.
- "Open the call" goes to a different call from the one copied (the "Back to the call" mismatch, research surprise 2).
- The banner names the wrong call after overlapping Edits.

**Changed**
- `e2e/request-header.spec.ts` — a server that holds its answers (the `panel-actions.spec.ts` pattern), helpers
  `sendTo`, `editNewest`, `runId` (unique names per run: the database persists across `--repeat-each`), and five
  scenarios:
  - "Edit of a call names the call in a banner and shows 'Not sent yet'; Send fills the response and keeps the banner;
    New removes it" — banner text `Editing a copy of call #<id from the call record> · GET
    /api/orders/1287?notify=true · 200 ·`, the panel, no result, the unlinked chip; Send → result 200, no panel,
    banner kept; New → no banner, no chip.
  - "Open the call goes to the call the copy was made from, not the call opened last" — `/opened-last` opened, back to
    the request, the copy made from a search result → "Open the call" shows that call.
  - "a send still in flight when Edit is pressed does not fill the copy's response area" — a held send, Edit of an
    earlier call, the held send released and listed with 200 → the panel stays, no result.
  - "a call with no response names what happened to it in the banner" — a refused connection to `127.0.0.1:9` →
    `GET /refused · network ·`.
  - "a Replay after the Edit shows its response under the copy and keeps the banner".
- `e2e/multipart-edit-failures.spec.ts` — "when two Edits overlap…" also asserts the banner names `POST /from-b`.

**Red** (one mutation at a time; rebuilt, run, restored; source checked after)

| Mutation | Red scenario and assertion |
|---|---|
| `editCall` sets no origin | banner — `toBeVisible` not found, line 220 (`editNewest`) |
| a Send's result never counts as the copy's (`? false`) | banner — result "200" not found, line 232 |
| `newForm` keeps the origin | banner — `toHaveCount(0)` Received 1, line 237 |
| "Open the call" switches to the call view (the old "Back to the call") | Open the call — Received ".../opened-last", line 260 |
| a result from any form counts as the copy's (`? true`) | in flight — panel not found right after Edit, line 281 |
| the result tagged with the form identity when it lands, not when it starts | in flight — panel not found after the held send completed, line 287 |
| the error code replaced by `?` | no response — Received "· ? ·", line 295 |
| a replay counts only if started before the Edit (`<`) | Replay — result "200" not found, line 306 |
| the guard after Edit's body read removed | two Edits overlap — form "from-a", line 150 (`multipart-edit-failures.spec.ts`) |

The last row went red on the existing form assertion before reaching the new banner line. The banner and the form are
set behind the same guard, so the banner assertion has no red run of its own.

**Verification**

```
$ npm run build && npx playwright test e2e/request-header.spec.ts e2e/multipart-edit-failures.spec.ts --repeat-each=3
  45 passed (22.9s)
$ npm run test:e2e
  149 passed (1.9m)
$ npm run test:unit
      Tests  486 passed (486)
$ npm run typecheck
(no errors)
$ npm run lint
exit 0
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output)
```

First runs: the banner id was read before the call record switched to the new call (`editNewest` now waits for the
call's URL); search results show only from the request view (the scenario goes back to the request first); the
in-flight row is listed by a poll, so the earlier call is selected by URL, not position. All three were defects in the
scenarios, not in the app.

PASS — phase 3's verification has run: the named specs and full suite (lz-build entry), and the scenarios above, each
shown red and run 3 times.

**Drift:** decision — the plan's "a second Edit while the first is loading shows the second call's banner" is an
assertion added to the existing overlapping-Edits scenario instead of a new one; it reuses that scenario's held body
read.

## Phase 4 — A template names its source; a detected environment is announced

- **Executor:** lz-e2e (scenarios)
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Risk:** a notice names a template or environment for a form it no longer describes (kept after New, or after the
user changes the select), or never appears because the move made by `followDetected` clears it (R5).

**Changed** — `e2e/request-header.spec.ts`:
- "a template names its source until the form is replaced" — an OpenAPI spec with a per-run title imported and
  `POST /orders` opened → "From <title> / orders / POST /orders"; New → no notice.
- "a full URL recorded under another environment is announced until the select is changed" — a per-run environment
  under the capture server, select on All, a full URL under it sent → "Recorded under <env> · selector moved to
  <env>"; All chosen → no notice.

**Red**

| Mutation | Red scenario and assertion |
|---|---|
| template notice never drawn | template — notice not found, line 334 |
| `newForm` keeps the origin | template — `toHaveCount(0)` Received 1, line 339 |
| `followDetected` sets no notice | detected — notice not found, line 355 |
| the select's `onChange` does not clear the notice | detected — `toHaveCount(0)` Received 1, line 360 |
| the notice cleared inside `chooseEnvironment` instead of `onChange` (R5) | detected — notice not found, line 355 |

**Verification** — the run in phase 3's entry above (45 passed over 3 runs; full suite 149 passed).

PASS — phase 4's verification has run: the named specs and full suite (lz-build entry), and both scenarios, each
shown red and run 3 times.

**Drift:** none

## Phase 5 — The header matches screens 01, 06, 10 and 11; every gate green; records updated

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Changed**
- `context/changes/request-header-bar/design-11-template.png`, `design-11-detected.png` — screen 11's cards `Sso3t`
  and `AXPRb` exported from Pencil, beside `design-01-request-bar.png`, `design-06-save-bar.png` and
  `design-10-main.png` from the earlier phases.
- `context/foundation/test-strategy.md` — T2.10's coverage cell names `e2e/request-header.spec.ts` (and the banner
  check in `multipart-edit-failures.spec.ts`); a `revised:` line; `updated: 2026-12-06`.
- `context/foundation/roadmap.md` — M3 slice 2 "built 2026-12-06, awaiting review"; `updated: 2026-12-06`.

**Comparison** (app screenshots from `launchWithTestDatabase()` runs; design exports from Pencil)

| State | App | Design | Remaining difference |
|---|---|---|---|
| Request bar, path under an environment (01) | `shot-phase1-path.png` | `design-01-request-bar.png` | The method select shows the browser's own arrow, not the chevron icon. |
| Saved request with unsaved changes (06) | `shot-phase2-unsaved.png` | `design-06-save-bar.png` | The name is clipped at the test window's width (about 710 px against 1052 px); the export draws outlines around the folder select and the name that the app does not draw. |
| Edit copy before sending (10) | `shot-phase3-edit-copy.png` | `design-10-main.png` | "← Back to the call" above the banner (slice 5); no "Response" heading above the panel (slice 4); call id 6+4 characters (plan decision). |
| Opened from a template (11) | `shot-phase4-template.png` | `design-11-template.png` | None in wording, icon or tint; the app shows the notice under its full request bar. |
| Full URL recorded under an environment (11) | `shot-phase4-detected.png` | `design-11-detected.png` | None in wording, icon or tint. |

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build && npm run test:e2e
All matched files use the correct format.
Finished in 175ms on 119 files using 14 threads.
 Test Files  19 passed (19)
      Tests  486 passed (486)
 Test Files  16 passed (16)
      Tests  449 passed (449)
  149 passed (1.9m)
exit 0
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

`body-safety.spec.ts` passed in the run (lines 116–118 of the log) with `securitypolicyviolation` events recorded; no
violation.

PASS — the five gates pass in one sequence, the BOM search is clean, the five states are recorded beside the design
with each remaining difference listed.

**Drift:**
- decision — the plan asked for the four screenshots "from an e2e run on the seeded test database" → they come from
  one throwaway spec per phase, each started through `launchWithTestDatabase()` on its own `dp_test_*` database and
  deleted after; no durable screenshot spec was added.
- decision — the plan named T2.9 and T2.10 coverage cells → only T2.10's: the new scenarios assert which call and
  which response are on screen, and none asserts that something is in view, which is T2.9.

## Review follow-up — fix-now findings F1, F2, F3 (`review.md`)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Changed**
- F1 — `src/renderer/app.tsx`: `deleteFolder` and `deleteSaved` clear `baseline` when they clear the link (read
  through `formLinkRef`, outside the `setFormLink` updater), as `plan.md:175` said. Nothing visible changes: the marker
  already rendered only while the form is linked. No scenario can observe it; checked by typecheck and the full suite.
- F2 — `CallOrigin`, `TemplateOrigin`, `FormOrigin`, `templateTrail`, `pathOf`, `statusOf` and `callOrigin` moved
  from `src/renderer/request/form-origin.tsx` to `src/renderer/request/form-state.ts`, where the plan put the pure
  helpers; `form-origin.tsx` keeps the components; `app.tsx` imports from `form-state.ts`.
  `src/renderer/request/form-state.test.ts` — 16 cases: `pathOf` (path and query, no path, fragment left out, an
  unparsable URL as recorded), `statusOf` (a status code, each of the five error codes, in flight, interrupted),
  `templateTrail` (all parts, empty directory, name only), `callOrigin`.
- F3 — two more red runs for phase 1's scenario (below). No code change.

**Red** (tests written after the code; one mutation at a time, restored, `cmp` against the original)

| Mutation | Red |
|---|---|
| `pathOf` drops the query | "a full URL: path and query", "the fragment is left out" |
| `pathOf` returns `''` for an unparsable URL | "a URL that does not parse is shown as recorded" |
| `statusOf` returns `'error'` for every error | the five "names the error code …" cases |
| "in flight" and "interrupted" swapped | both no-completion cases |
| `templateTrail` keeps empty parts | "leaves out an empty directory", "is the name alone when only a name is known" |
| F3: `RequestBar` always given the first environment | dimmed base — Expected "http://beta.test", Received "http://alpha.test/api", line 111 |
| F3: a base drawn before a full URL too (`isPath` check removed) | dimmed base — `toHaveCount(0)` Received 1, line 114 |

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build && npm run test:e2e
All matched files use the correct format.
      Tests  502 passed (502)
 Test Files  16 passed (16)
      Tests  449 passed (449)
  149 passed (1.9m)
exit 0
$ npx playwright test e2e/request-header.spec.ts --repeat-each=3
  36 passed (12.9s)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

PASS — the baseline goes with its link; the helpers sit where the plan put them with every branch covered and each
case shown red; phase 1's scenario is shown red for each of its three behaviours.

**Drift:** decision — the `callOrigin` fixture types its response body `as never`: the test reads only the status
code, and building a full stored body would add a fixture nothing asserts on.

## Code review follow-up — host `/code-review`, 2026-12-06

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Source:** first `/code-review` pass on the working tree: 2 important findings, 3 nits; no AGENTS.md rule broken.
Author: "Save ends the copy display" for finding 1; "Yes, fix all five".

**Changed**
- Finding 1 (important) — `src/renderer/app.tsx` `saveForm`: a save that links the form (same `formIdentity`) clears
  `origin`, so the banner, the unlinked chip, the template notice and "Not sent yet" go. Before, the bar showed the
  bright bookmark beside "not linked to a saved request", and the banner said Save makes a new saved request.
- Finding 2 (important) — `followDetected` takes the `formIdentity` captured when Send was pressed and sets the
  detected notice only if the form is still that one; the select still moves, as before the notice existed. Before, a
  send that resolved after Edit or New put "Recorded under <env>" on a form that never sent.
- Nit 3 — `.url-mirror` `line-height: 38px` (the field's 40px less its two 1px borders, as the input is); it was
  40px, about 1px below the input's caret and selection.
- Nit 4 — `urlRuns` returns `extra`: after a base, the leading slashes past the first, which `composeUrl` drops;
  `RequestBar` draws them faint (`.url-extra`). The review proposed drawing the path with its slashes collapsed; the
  drawn copy must hold the input's exact text for the caret to line up, so the slashes stay and are drawn faint.
- Nit 5 — the stale `SavedRequestBar` comment above `SavedRequestList` removed.
- `src/renderer/request/form-state.test.ts` — case "leading slashes past the first, which composeUrl drops, are their
  own run after a base" (`///orders` → base, `extra: '//'`, path `/orders`).
- `e2e/request-header.spec.ts` — "a Save that links an Edit copy or a template form ends the copy display"; "a send
  that lands after the form was replaced moves the select but announces nothing on the new form" (the held server, an
  environment under it, New while in flight).

**Red** (written before the fixes and run against the code as it was)

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts
     × leading slashes past the first, which composeUrl drops, are their own run after a base
      Tests  1 failed | 40 passed (41)
$ npx playwright test e2e/request-header.spec.ts -g "ends the copy display|announces nothing"
  ✘ … a Save that links an Edit copy or a template form ends the copy display
    Error: expect(locator).toHaveCount(expected) failed — Expected: 0, Received: 1 — line 369 (banner)
  ✘ … a send that lands after the form was replaced moves the select but announces nothing on the new form
    Error: expect(locator).toHaveCount(expected) failed — Expected: 0, Received: 1 — line 421 (notice)
```

The first run of the second scenario failed earlier, on the scenario's own guess at the option label (a base with a
path is listed without a trailing slash); corrected, then red on the notice as above. The template half of the first
scenario was not reached by its red run; a mutation keeping a template origin through Save turned it red at line 396
(`toHaveCount(0)`, Received 1).

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build && npm run test:e2e
All matched files use the correct format.
      Tests  503 passed (503)
 Test Files  16 passed (16)
      Tests  449 passed (449)
  151 passed (1.9m)
exit 0
$ npx playwright test e2e/request-header.spec.ts --repeat-each=3
  42 passed (14.9s)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

Nit 3 has no scenario: a screenshot with the input's glyphs drawn in red over the copy showed no red fringe, at a
size too small to settle a 1px offset; the value comes from the box arithmetic above.

PASS — both important findings have a scenario seen red before the fix and green after; the nits are applied.

**Drift:** decision — nit 4 draws the dropped slashes faint instead of collapsing them, for the reason above.

## Second code review follow-up — host `/code-review`, 2026-12-06

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Source:** second `/code-review` pass: 2 findings marked important, 4 nits; nothing blocking. Author: finding 2 —
"B's response, banner stays (as now)"; fix finding 1 and nits 3, 4, 5, 6.

**Changed**
- Finding 1 — `saveForm`: when Save ends the copy display and the response on hand does not belong to the copy
  (`belongsToCopy`), the result and the picked response are cleared. Before, a response held back by "Not sent yet"
  (a send from the form before the Edit) appeared under the newly saved request.
- Finding 2 — not changed. A replay of any call, started after the Edit, fills the copy's response area; the author
  confirmed the revision 3 decision for a replay of a different call.
- `src/renderer/request/form-state.ts` — `ResultFrom` and `belongsToCopy(from, origin, identity)`, the rule `notSent`
  used inline; `App` uses it for `notSent` and in `saveForm` (read through `resultFromRef` and `originRef` after the
  save's await). `statusOf` takes a completion or History's summary of one.
- Nit 3 — `detected` holds the environment's id; the notice shows only while the select shows that environment, with
  its current name (`detectedName`).
- Nit 4 — `RequestBar` also re-syncs on `keydown` and `input`. A ResizeObserver was added and removed again: a
  resize was already followed without it (see Red).
- Nit 5 — `TemplateOrigin.templateName`: when the sidebar's list does not hold the template, the notice reads "From
  template <name> / METHOD url" instead of giving the template's name as the source.
- Nit 6 — the banner's status comes from History's entry for the copied call while History lists it
  (`copiedCall`, `bannerStatus`), so a copy of a call in flight shows how it ended; the status taken at Edit
  otherwise. `EditBanner` takes `status`.
- `src/renderer/request/form-state.test.ts` — `belongsToCopy` (5 cases); the fallback trail case replaces "is the
  name alone when only a name is known".
- `e2e/request-header.spec.ts` — four scenarios: "saving a copy does not bring back a response that was held off
  it"; "the banner follows a copied call that was still in flight to its status"; "the detected notice goes when its
  environment is deleted"; "the coloured URL stays with the field when the window is resized". `beforeEach` selects
  All (see Verification).

**Red**

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts      (before belongsToCopy and templateName)
     × names the template itself, not a source, when the source is not known
     × a Send from this form
     × a Replay started after the Edit
      Tests  3 failed | 43 passed (46)
```

| Mutation (rebuilt, run, restored) | Red |
|---|---|
| `saveForm` does not clear the held-off result | held off — `result` `toHaveCount(0)` Received 1, line 453 |
| banner status taken at Edit (`origin.status`) | follows a copied call — Received "· in flight ·", line 471 |
| `follow` does nothing | window is resized — poll Received false, line 524 |
| notice shown whatever the select shows, falling back to the id as its name | environment is deleted — `toHaveCount(0)` Received 1, line 493 |

Two single mutations stayed green, and say what each scenario protects:
- `onScroll` removed, or the ResizeObserver removed: the resize scenario passed. A resize that moves the input's
  scroll is followed by another path (the input's scroll event or a render); only removing the re-sync itself
  fails it. The ResizeObserver added nothing observable and was removed.
- the select check removed alone (`detected === environmentId`): the deleted environment is no longer in the list,
  so the lookup hides the notice. The scenario fails when both the check and the lookup are gone.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build && npm run test:e2e
      Tests  508 passed (508)
 Test Files  16 passed (16)
      Tests  449 passed (449)
  ✘   86 e2e/request-header.spec.ts:435:5 › saving a copy does not bring back a response that was held off it
  1 failed
  154 passed (2.0m)
```

The failure: `sendTo` waited for History to grow by one, but the scenario before it leaves the select on its own
environment, so History listed only that environment's calls. A dependency between scenarios, not an app defect;
`beforeEach` now selects All. After:

```
$ npx playwright test e2e/request-header.spec.ts --repeat-each=3
  54 passed (20.0s)
$ npm run test:e2e
  155 passed (1.9m)
$ npm run lint
exit 0
$ npm run typecheck
(no errors)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

Unit (508) and integration (449) passed in the first sequence; no file they cover changed after it.

PASS — finding 1 and nits 3–6 fixed, each new scenario seen red; finding 2 kept by the author's decision.

**Drift:**
- decision — nit 4: the plan of this pass added a ResizeObserver; it was removed, since a resize was followed without
  it.
- decision — finding 2 kept as built (author).

## Third code review follow-up — host `/code-review`, 2026-12-06

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Source:** third `/code-review` pass: 1 important, 4 nits. Author: "Fix all five, then one more pass".

**Changed**
- Finding 1 (important) — `run` takes `originSeq` when it starts; a result (or a rejected invoke's error) that lands
  after an Edit happened during the run is not shown. Before, a send from the form before the Edit that finished
  after the copy was saved appeared under the saved request; the second pass's fix covered only a result that had
  already landed. Outside an Edit (New, an open) nothing changes: a late result still shows, as before this change.
- Nit 2 — `saveForm` keeps a result only if it was sent from the copy's own form (`{form: identity}`); a replay's
  response, of any call, goes when Save ends the copy display.
- Nit 3 — `openSaved` takes the baseline as `requestOf(savedRequest.request)`, the shape the form side is compared
  in, so a request stored with a nameless row or an unpicked file part opens with nothing unsaved.
- Nit 4 — `overflow: hidden` removed from `.url-field` (it clipped the focus outline of the method select and URL);
  `.url-field:focus-within` turns the field's border accent, since the two controls draw no border of their own.
- Nit 5 — the unsaved and unlinked chips can shrink (`min-width: 0`) and end in an ellipsis, with the full text in
  their `title`; the folder select can shrink (`min-width: 0`, `max-width: 180px`); the name field's minimum is 60px.
  A `flex-shrink: 0` on the buttons was added and removed: a red run showed it did nothing (below).
- `e2e/request-header.spec.ts` — four scenarios: "a send that lands after an Edit copy was saved does not show under
  the saved request"; "a Save keeps no replay's response under the saved request"; "a saved request stored with a
  nameless row opens with nothing unsaved" (stored through `callOperation(saveSavedRequest)`, then a reload);
  "the save bar keeps Save in view in a narrow window, however much is unsaved" (900 px wide, seven parts unsaved).
- `shot-focus-method.png` — the request bar with the Method select focused: the field's border is accent.

**Red**

All four scenarios were run against the build before the fixes and failed at their last assertion: `result`
`toHaveCount(0)` Received 1 (lines 553 and 571), `unsaved` `toHaveCount(0)` Received 1 (line 592), Save
`toBeInViewport` ratio 0 (line 611).

| Mutation (rebuilt, run, restored) | Red |
|---|---|
| `run` shows every landed result | lands after an Edit copy — line 553 |
| Save keeps a replay's result | keeps no replay — line 571 |
| baseline not passed through `requestOf` | nameless row — line 592 |
| `.unsaved` without `min-width: 0` (run again after the folder-select change) | narrow window — Save ratio 0, line 611 |

Stayed green, and removed or kept for what they are: the buttons' `flex-shrink: 0` (removed); the chips'
`overflow: hidden; text-overflow: ellipsis` (kept: it decides how the cut text looks, not whether Save is in view).
Nit 4 has no scenario; `shot-focus-method.png` shows the accent border.

**Verification**

The first full sequence failed the narrow-window scenario (Save 69% in view): the main area is narrower there than in
a run of the spec alone, and the folder select and name field did not give enough room. `--repeat-each=3` of the
spec alone printed "63 passed" with the same scenario failing 3 times. After the folder-select and name-field change:

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build && npm run test:e2e
      Tests  508 passed (508)                (unit, first sequence)
 Test Files  16 passed (16)
      Tests  449 passed (449)                (integration, first sequence)
$ npm run build && npm run test:e2e
  159 passed (2.0m)
$ npx playwright test e2e/request-header.spec.ts --repeat-each=3
  66 passed (24.5s)                          (22 scenarios × 3)
$ npm run lint
exit 0
$ npm run typecheck
(no errors)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

Unit and integration ran in the first sequence; only CSS changed after it.

PASS — finding 1 and nits 2–5 fixed; each new scenario seen red before its fix.

**Drift:** decision — nit 5 also lets the folder select shrink and lowers the name field's minimum to 60px; the chips
alone did not keep Save in view in the full suite's layout.

## Fourth code review follow-up — host `/code-review`, 2026-12-06

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-06
- **Finished:** 2026-12-06

**Source:** fourth `/code-review` pass: nothing rated important; 1 pre-existing, 4 nits, none confirmed. Author: "Fix
2 and 5, then stop".

**Dispositions**
- 1 (pre-existing) — a Send's response can land under a form opened after Send was pressed (New, open saved, open
  template); only an Edit holds it back. **Accept:** behaviour from before this change, and `plan.md` Out of scope
  keeps the previous response for those forms. Slice 4 (response panel) is the place to decide it.
- 2 (nit) — **fixed.** `leaveCopy()` in `openTemplate` and `openSaved` clears the result and picked response when
  the form being replaced is an Edit copy, as `saveForm` does: a replay's response under the copy is no response of
  what opens. New keeps the previous response, as the plan's Out of scope says.
- 3 (nit) — the coloured copy may stop up to 14 px short of the caret at the end of a long URL. **Dispute:** phase 1
  measured `scrollLeft` 1512 on both the input and the copy with End pressed on a 230-character URL, and
  `shot-phase1-long-end.png` shows them aligned. Not reproduced.
- 4 (nit) — the template notice can name a stale source if the list reloads during the open. **Accept:** needs a
  re-import during the click's await; returning the source with `getTemplate` changes the server, outside this
  change's boundary.
- 5 (nit) — **fixed.** `sentText(sent, now)` in `form-state.ts`: the time for a call sent today, the date and time
  otherwise; the banner uses it.

**Changed**
- `src/renderer/app.tsx` — `leaveCopy`, called in `openTemplate` and `openSaved` after the form identity moves.
- `src/renderer/request/form-state.ts`, `form-state.test.ts` — `sentText` and two cases.
- `src/renderer/request/form-origin.tsx` — the banner's time through `sentText`.
- `e2e/request-header.spec.ts` — "opening a saved request over an Edit copy does not keep a replay's response".

**Red**

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts      (sentText stub: time only)
     × carries the date for a call sent on another day
      Tests  1 failed | 47 passed (48)
$ npx playwright test e2e/request-header.spec.ts -g "opening a saved request over"   (before leaveCopy)
  ✘ … result toHaveCount(0) — Expected 0, Received 1 — line 639
```

Mutation `leaveCopy` doing nothing (rebuilt, run, restored): the same assertion red, line 639.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build && npm run test:e2e
All matched files use the correct format.
      Tests  510 passed (510)
 Test Files  16 passed (16)
      Tests  449 passed (449)
  160 passed (2.0m)
exit 0
$ npx playwright test e2e/request-header.spec.ts --repeat-each=3
  69 passed (25.8s)                          (23 scenarios × 3, no failures)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

PASS — nits 2 and 5 fixed with a red run each; 1 and 4 accepted, 3 disputed, with reasons.

**Drift:** decision — nit 2 changes what the response area shows when a template or saved request opens over an
Edit copy, against `plan.md` Out of scope ("The previous response stays for those, as today"); the author chose the
fix, and it applies only when the form being replaced is an Edit copy.
