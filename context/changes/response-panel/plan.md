---
change_id: response-panel
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
revision: 1 — after lz-plan-review (2 blocking, 4 worth fixing), 2026-12-09
inputs: [change.md, research.md]
---

# Plan: Restyle the workspace response panel — status header, chips, Request as sent tab, Split by auth

## Approach

Move first, then restyle one row at a time. Phase 1 moves the response components out of `src/renderer/app.tsx` into
`src/renderer/response/` with no behaviour change and no spec edited, the pattern `request-editors` used for the
request form. The helpers they share with History (`codeText`, `outcomeClass`, `durationText`, `abbreviate`,
`authLabel`, `hostOf`, `textDecoder`, `isMultipart`, `boundaryOf`, the `ReadableCall` type) move to one module both
sides import, and `PartsList` with its readers moves into `response/` in the same step, so nothing under `response/`
imports `app.tsx` in any phase (research §2; `body-code-editor` F4 was an import cycle from the opposite choice). Each
later phase then changes one row of screen 01 from the top down (header, tabs, Pretty/Raw, strip, notice) and ports
the specs that row's locators touch, inside the same phase.

The call record stays as it is. `CompletionView` and `BodyText` are shared with it (research §2, `app.tsx:2459-2463`),
and the boundary keeps slice 5 out. They take a `place: 'workspace' | 'record'` prop: the record id, the "Request as
sent" tab and Pretty/Raw on the tab row exist only for `'workspace'`. The call record passes `'record'` and renders
the same DOM as today. Slice 5 can then switch the record to the new pieces by changing that one argument.

Two author decisions (2026-12-09) shape the strip and the tab row. The strip always ends with a Split by auth switch,
plus the auth chip while it is on, and the "Compare" note of screen 01 is not built. Pretty/Raw moves to the
workspace tab row; the call record keeps its in-body control until slice 5. Nothing in `src/core/`, `src/server/` or
`src/shared/` changes: every value the design shows is in the renderer already (research §3). The one gap, the
request of a picked response, is closed by keeping `call.send` in `Picked`, which `pickResponse` already receives
(`app.tsx:1137`).

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Restyle `CompletionView` for both places at once | Changes the call record's response column, which `change.md` puts in slice 5; screen 02 stacks headers then body there, so a restyle now would be undone then. |
| A separate workspace copy of `CompletionView` | Two components for one response header; a fix to the pill or the error branch would have to be made twice. One component with a `place` prop keeps one header. |
| Restyle in place, move the files in the last phase | Every restyle phase would touch the 4,673-line `app.tsx`, and the move would be done with the specs already ported, so a regression from the move could not be told apart from one from the restyle. |
| Lift the Pretty/Raw state into the workspace's `App` state | The choice belongs to one body (reset per body, `app.tsx:3049`; read by in-flight page formatting through a ref, `app.tsx:3195-3196`). `CompletionView` is keyed by completion id (`app.tsx:2459`), so state held there resets per response with no extra code. |
| The Split by auth control in the strip as a local toggle | Rejected by `history-grouping` ("Three settings for one idea"). The switch keeps driving the shared `dp.splitByAuth` preference. |
| The design's 4 + 4 record id (`#672e…a91f`) | `request-header-bar` kept `shortId` (6 + 4) everywhere until slice 5; the breadcrumb uses it (`app.tsx:2321`). The chip uses `shortId` too. |
| Build the "Compare · Postman would keep only the last one" note | Not chosen by the author (2026-12-09). `history-grouping` also put any diff of two calls out of scope. |

## Out of scope

- The call record's look: `CallPanel` keeps its markup, its in-body Pretty/Raw and its Request as sent column (slice 5).
  Phase 1 moves code it calls; the DOM it renders does not change.
- The History title row's Split by auth button stays a pressed button; its restyle is slice 7.
- The screen 03 response states (in flight, response received but not recorded, database not running): slice 10.
- The "Compare" note and any comparison of responses.
- New text for the auth label or the strip's sub-label beyond the design's "delete any you don't need" (off) and
  "· … only" (on): the label keeps `authLabel`'s format (`app.tsx` `abbreviate`, 12 + "…" + 4). The design's
  "Bearer …a91f" masking is the open slice 8 decision on masked auth labels.
- The request body editor, the request tabs and anything above the response (slices 1–3).
- Exact pixel parity beyond what a screenshot beside the design shows (roadmap exit criterion 1: the author judges
  alignment).

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | The response components depend on `app.tsx` only through the seven symbols research found (`Opened`, `ReadableCall`, `abbreviate`, `codeText`, `durationText`, `outcomeClass`, `textDecoder`); found by a name scan of top-level declarations, 2026-12-09. `Opened`/`stateText` stay with `CallPanel`. | Phase 1 needs more helpers moved, or a cycle appears. Phase 1 stalls until they move. | yes — text-verified only; Phase 1's first step is `npm run typecheck` with the move, which settles it in minutes. No spike. |
| A2 | Keeping Pretty/Raw state in `CompletionView` and passing it into `BodyText` as a controlled value keeps `PagedBodyText`'s ref in step (it reads the view while a page formats). | A page formatted after a switch uses the old view. Phase 4. | yes — the existing paged scenarios in `e2e/bodies.spec.ts` run on the call record (`panel()` is `call-panel`, `bodies.spec.ts:62`), which keeps its own control, so they do not cover this. Phase 4 adds a workspace paged scenario and shows it red with the ref update removed (lessons: "Show each test red"). |
| A3 | e2e locates Body/Headers tabs, Pretty/Raw and the strip by the names and test ids listed in research §5. | A spec breaks in a phase that did not plan to port it. | no — the full suite runs at every phase; a break is ported in that phase. |
| A4 | `role="switch"` with `aria-checked` on a `<button>` keeps the accessible name "Split by auth" and is excluded from `responses.spec.ts:50`'s chip matcher (which matches role `button`). | Chip counts in `responses.spec.ts` include the switch. Phase 5. | no — Phase 5 runs that spec. |
| A5 | `lucide-react` icons render under the production CSP. | A CSP violation in `body-safety.spec.ts`. | no — verified for slice 2 (`request-header-bar` record: "It passed the CSP recording"). |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | Response components and `PartsList` live in `src/renderer/response/`; app unchanged | `app.tsx`, new `src/renderer/response/*`, new `src/renderer/call-text.ts` | lz-build | typecheck, lint, unit, full e2e green with no spec edited; no `response/` file imports `app.tsx` |
| 2 | Workspace response header as screen 01: icons, Recorded chip with record id | `response/completion-view.tsx`, `index.css`, one e2e spec | lz-e2e | new scenario: chip shows `#<shortId>` of the shown call, also for a picked response |
| 3 | "Request as sent" tab in the workspace, with Body and Headers counts | `response/completion-view.tsx`, new `response/request-as-sent.tsx`, `app.tsx` (`Picked`, `pickResponse`, `CallPanel` column) | lz-e2e | new scenario: the tab shows the shown response's own request, picked or not (T2.10), red with the result's request used for a pick |
| 4 | Pretty / Raw on the workspace tab row | `response/completion-view.tsx`, `response/body-text.tsx`, `index.css`, `e2e/support.ts` (`showBodyView`), `e2e/bodies.spec.ts` | lz-e2e | `bodies.spec.ts`, `body-safety.spec.ts` green; new workspace paged scenario red with the ref sync removed |
| 5 | Strip as screen 09: one-outline chips with ×, Split by auth switch and auth chip, sub-label | `response/responses-strip.tsx`, `index.css`, `responses.spec.ts`, `delete.spec.ts` if needed | lz-e2e | `responses.spec.ts`, `delete.spec.ts`, `history-grouping.spec.ts` green; switch reports `aria-checked` |
| 6 | "Not in X" as screen 11's notice box under the strip | `response/responses-strip.tsx` or new `response/environment-notice.tsx`, `environment-history.spec.ts` | lz-e2e | ported `environment-history.spec.ts:170` asserts the notice, its host and request |
| 7 | Screens 01 and 09 shown beside the app; all gates green | `context/changes/response-panel/`, `test-strategy.md` rows | lz-build | screenshots from an e2e run on the seeded test database; unit, integration, e2e green; no CSP violation |

### Phase 1 — Response components live in `src/renderer/response/`

**Changes:**
- New `src/renderer/call-text.ts`: `ReadableCall`, `codeText`, `outcomeClass`, `durationText` (`app.tsx:3755-3810`),
  `abbreviate` (`:2478`), `authLabel`, `hostOf`/`pathOf` (`~:3775-3786`), `textDecoder` (`:128`). `app.tsx` imports
  them; History keeps using them unchanged.
- New `src/renderer/response/`: `result-view.tsx` (`ResultView`, `pickedText`), `completion-view.tsx`
  (`CompletionView`, `statusClass`, `statusLabel`, `STATUS_TEXT`), `responses-strip.tsx` (`ResponsesStrip`,
  `ResponseChip`), `header-table.tsx`, `body-text.tsx` (`BodyText` through `PagedBodyText`, `app.tsx:2978-3349`).
  `Picked` moves with `ResultView` as an exported type.
- `call-text.ts` also takes `isMultipart` (`app.tsx:2168`, also used by the send path at `app.tsx:520`) and
  `boundaryOf` (`:2164`). New `response/parts-list.tsx`: `PartsList` (`:2210`), `scanInline` (`:2196`), `PartsOutcome`
  (`:2191`), `readWholeBody` (`:2172`). Phase 3 renders `PartsList` from `response/`; moving it now keeps that phase
  free of an import from `app.tsx` (the `body-code-editor` F4 cycle).
- `CallPanel`, `stateText` and `shortId` stay in `app.tsx` and import what they render.
- Move only: no rename of a test id, class or accessible name, and no spec file in the diff.

**Verification:**

```
$ npm run typecheck && npm run lint && npm run test:unit
expected: exit 0
$ npm run test:integration
expected: exit 0 (needs docker compose up -d mongo and .env)
$ npm run test:e2e
expected: all specs pass, no CSP violation recorded
$ rg -l "from '\.\./app'" src/renderer/response src/renderer/call-text.ts
expected: no output
$ git diff --stat aa9354d -- e2e
expected: no output
```

**Done when:** all of the above hold and `wc -l src/renderer/app.tsx` is below 4,673 by at least the moved ranges.

**Executor:** lz-build — a refactor whose safety net is the existing suite; a test-first loop adds nothing.

### Phase 2 — Workspace response header as screen 01

**Changes:** `CompletionView` takes `place` and, for `'workspace'`, a `recordId`. Workspace header: `Timer` and
`FileText` icons in the two meta spans, `Lock` icon in the Recorded chip, and a second span `#<shortId(recordId)>`
(design `nGDU3 > Lmi81`). `recordId` is `result.send._id` or `picked.sendId`. Icons are `aria-hidden`. The chip's
accessible text is the executor's choice (not drawn, not decided); the scenario reads the id from the visible text. The call record passes `place="record"` and renders as today.

**Verification:** a scenario in `e2e/responses.spec.ts`: send, read the Recorded chip, open the call, read the
breadcrumb id; they match. Pick an older response from the strip; the chip shows the older call's id.

```
$ npx playwright test e2e/responses.spec.ts
expected: pass; red when recordId is always result.send._id
```

**Done when:** the scenario passes and is shown red as stated; full e2e green.

**Executor:** lz-e2e — the risk is which id is on screen after a pick, observable only in the assembled UI.

### Phase 3 — "Request as sent" tab, with Body and Headers counts

**Changes:**
- Extract the call record's Request as sent column body (`app.tsx:2427-2452`: `HeaderTable`, `PartsList`, `BodyText`
  or "No body was sent with this request") into `response/request-as-sent.tsx`. `CallPanel` renders it with the same
  DOM (its heading and `sent` time stay in `CallPanel`).
- `Picked` keeps `send` from `pigeon.getCall` (`pickResponse`, `app.tsx:1137`). `ResultView` passes the shown
  response's `send.request` to `CompletionView`.
- Workspace tab row: Body with its kind count (`bodyKind(headers)`: JSON, XML, or nothing for `raw`), Headers with
  its count, "Request as sent" with the request header count. Counts are `aria-hidden`, so the tabs' names stay
  "Body" and "Headers" (`shell.spec.ts:230-239` uses `exact: 'Body'` and `/^Headers/`). New test ids:
  `response-request-headers`, `response-request-body`.
- A network-error completion (`'error' in completion`, `app.tsx:2855`) has no tabs today and gets none.

**Verification:** a scenario: send `POST /a` with header `X-Run: 1`, then the same request with `X-Run: 2`; pick the
first response; the Request as sent tab lists `X-Run: 1`. Then T2.10: send a third time with `X-Run: 3`; pick
response A (`X-Run: 1`) with its `getCall` held by `stubOperation` (no tabs are shown while it loads,
`app.tsx:2531-2538`); pick response B (`X-Run: 2`); release A; `settle(page)`; open Request as sent: it lists
`X-Run: 2` and B's chip is pressed.

```
$ npx playwright test e2e/responses.spec.ts
expected: pass
red run 1: ResultView passes result.send.request for a picked response → the X-Run: 1 assertion fails
red run 2: the latestPick check in pickResponse removed → the late A answer replaces B, the X-Run: 2 assertion fails
$ rg -l "from '\.\./app'" src/renderer/response src/renderer/call-text.ts
expected: no output
```

Red run 2 shows the existing guard now also covers the request: `send` travels in the same `Picked` value the guard
sets.

**Done when:** the scenario passes, is shown red as stated, the call record's request column is unchanged
(`edit-and-export.spec.ts`, `replay.spec.ts` green), and `test-strategy.md` T2.10's coverage cell names the scenario
(lessons: "Update a test-strategy row's coverage cell").

**Executor:** lz-e2e — T2.10 is e2e-tier in `test-strategy.md`.

### Phase 4 — Pretty / Raw on the workspace tab row

**Changes:** `CompletionView` (`place='workspace'`) holds the response body's view (`'pretty' | 'raw'`) and draws the
segmented control at the right of the tab row, shown only while the Body tab is selected and the kind is not `raw`.
`BodyText`, `InlineBodyText` and `PagedBodyText` accept an optional controlled `view`; when given, `BodyViewLabel`
does not draw its buttons and keeps `data-testid="response-body-view"` with `data-view`, its sentence as `sr-only`
text, and the byte order mark note visible. The tab-row control carries `data-testid="response-body-view-control"`.

`showBodyView` (`e2e/support.ts:72-81`) finds the buttons from the `-view` element's parent, which no longer holds
them in the workspace; its 3 workspace callers (`bodies.spec.ts` ×2 with `result`, `send-and-record.spec.ts:64` with
`window`) would fail. It changes to look in `<testId>-view-control` or the `-view` element's parent, whichever exists
in the scope (`locator.or`). The 4 call-record callers (`panel()` scope) keep finding the in-body buttons. If both
places ever held a control in one scope, `getByRole` would match two buttons and Playwright's strict mode would fail
the test, so the union cannot hide a duplicate control. `PagedBodyText` writes a controlled view into `viewRef` as it does for
its own. The call record and the request body pass nothing and keep the in-body control.

**Verification:**

```
$ npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts e2e/send-and-record.spec.ts
expected: pass, no CSP violation
```

A new scenario in `e2e/bodies.spec.ts`, in the workspace (`getByTestId('result')`, as the T2.9 switch scenario at
`bodies.spec.ts:193` does): a stored JSON response over 1 MiB, Raw chosen on the tab row, then Load more; the appended
page is the recorded text, not formatted. It is run once with the controlled-view write to `viewRef` removed, and
fails. The T2.9 scenario at `bodies.spec.ts:193` keeps passing with the buttons on the tab row.

**Done when:** both specs pass, the red run is recorded in `progress.md`, and the Pretty/Raw buttons are found by role
`button` with `aria-pressed` as before.

**Executor:** lz-e2e — Monaco paging and the CSP are only observable in the built app in Chrome.

### Phase 5 — Strip as screen 09

**Changes:** each chip and its × drawn as one outline (`.chip-group`; the × stays a sibling `<button>`: a button
cannot nest in a button). Sub-label "N kept · delete any you don't need" when the split is off; "N kept · <authLabel>
only" when on. Split by auth: a `<button role="switch" aria-checked>` with a track and knob, label "Split by auth",
and an auth chip with `authLabel(auth)` while on. No Compare note. `responses.spec.ts:183` and any `aria-pressed`
assertion on the strip control are ported to `aria-checked`; the History title row's button is not touched.

**Verification:**

```
$ npx playwright test e2e/responses.spec.ts e2e/delete.spec.ts e2e/history-grouping.spec.ts e2e/status-filter.spec.ts
expected: pass
```

**Done when:** these pass, and turning the switch on in the strip makes History's title-row button pressed (one
preference), asserted in the ported scenario.

**Executor:** lz-e2e — the shared preference crosses two areas of the page.

### Phase 6 — "Not in X" as screen 11's notice

**Changes:** the strip label stops carrying " · X — this call is not in X". A notice under the strip
(`data-testid="environment-notice"`, `EyeOff` icon, `$warn` title) reads "X — this call is not in X", then "It was
sent to <host>. The strip lists the X responses of <METHOD path>; choose All environments to see every one."
`<host>` is `hostOf(result.send.request.url)`; `<METHOD path>` is `requestKeyOf(...)`. Shown when `resultOutside` is
set. The strip's own condition does not change (`app.tsx:1577-1578`: responses or `resultOutside`), so with no
responses under X the strip still shows "0 kept" above the notice, and the notice's "The strip lists…" always has a
strip to refer to. The notice is asserted `toBeInViewport()` as the strip is today (`environment-history.spec.ts:171`,
T2.9).

**Verification:** `environment-history.spec.ts:170` ported to the notice: it asserts the title and that the second
line names the capture server's host and the request path.

```
$ npx playwright test e2e/environment-history.spec.ts
expected: pass
```

**Done when:** the spec passes and the strip's label no longer contains "this call is not in".

**Executor:** lz-e2e.

### Phase 7 — Screens beside the design; all gates

**Changes:** screenshots of the workspace response (split off and on, and the environment notice) from an e2e run
on the seeded test database, saved as `shot-*.png` in this change folder beside PNG exports of design nodes `nGDU3`,
`drbb3` and `nn2ww`. Pencil's `Export` writes on the author's Mac, not in this checkout: export to a folder beside the
`.pen` file (e.g. `~/Documents/digital-pigeon-exports/`), ask for access to that one folder, stage the files, and copy
them in as `design-*.png` (the naming of `request-header-bar/raw/design-*.png`). `test-strategy.md` rows touched by phases 3–6 updated.

**Verification:**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
expected: all exit 0; no CSP violation
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
expected: no output
```

**Done when:** the gates pass and the screenshots are in the folder for the author's judgement (roadmap exit
criterion 1).

**Executor:** lz-build.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| Phase 1 move breaks a behaviour no spec covers | low | medium | Move-only diff, no spec edited, full suite run; the restyle starts only after it is green. |
| The `place` prop drifts into two diverging components | medium | low | Only three things branch on it (record id, Request as sent tab, Pretty/Raw position); slice 5 removes the branch. |
| Pretty/Raw controlled state desynchronises paged formatting | medium | high (wrong body shown) | A2, with a red run in Phase 4. |
| The Request as sent tab shows the result's request under a picked response | medium | high (T2.10: Edit or Replay from the wrong request) | Phase 3's held-answer scenario, shown red. |
| e2e porting takes most of the day, as in `workspace-shell` | high | low | Locators by test id and role kept stable; each phase ports only its own specs. |

## For the reviewer

**Revision 1 (2026-12-09), after `lz-plan-review`:** `PartsList` and its helpers move in Phase 1, and Phase 3 repeats
the no-import check (blocking 2); `showBodyView` changes in Phase 4 (blocking 1); Phase 3's race scenario is rewritten
so it can run, with a red run per mechanism; Phase 6 states the strip's condition; Phase 7 says how design images
reach this checkout; Phase 2's accessible text is no longer specified. No phase was added, removed or renumbered.

- **Weakest link: Phase 4.** Moving the view control out of the body inverts who owns the state, and paged bodies
  read it asynchronously. Check that A2's red run targets the right line.
- **The `place` prop.** Judge whether one prop with three branches is better than letting the call record pick up
  the new header now. The plan chose it to honour the slice 5 boundary.
- **Phase 3 touches `CallPanel`** by extracting its column body. Check that "same DOM" is a strong enough claim with
  `edit-and-export.spec.ts` and `replay.spec.ts` as the evidence.
- **Auth label text.** The plan keeps `authLabel` and does not adopt "Bearer …a91f"; confirm that deferring to slice 8
  is right.

## References

- `context/changes/response-panel/research.md` — every `file:line` above.
- Design: `pyg23 > nGDU3` (screen 01 response), `cedPq > drbb3` (screen 09), `d7Mff > nn2ww` (screen 11 notice).
- `context/archive/request-editors/record.md` — move-then-restyle pattern; no import from `app.tsx`.
- `context/archive/request-header-bar/record.md` — `shortId` kept until slice 5; lucide-react under CSP.
- `context/archive/history-grouping/record.md` — one Split by auth preference; no compare feature.
- `context/archive/environment-aware-history/record.md` — `resultOutside` and the strips following the select.
- `context/foundation/lessons.md` — red runs; test-strategy cells updated in the change.
- Author decisions, 2026-12-09: strip always ends with the switch, no Compare; Pretty/Raw on the workspace tab row,
  call record unchanged.
