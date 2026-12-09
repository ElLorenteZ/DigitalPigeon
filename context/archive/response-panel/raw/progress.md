---
change_id: response-panel
produced-by: lz-build
plan: plan.md
updated: 2026-12-08
---

# Progress: Restyle the workspace response panel as screens 01 and 09, and move it out of app.tsx

## Phase 1 — the response pieces live in `src/renderer/response/`, and nothing changes for the user

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Changed**
- `src/renderer/response/call-text.ts` (new, leaf: imports only types from core and the contract) — `ReadableCall`
  (`app.tsx:3755`), `shortId`, `abbreviate` (`:2474-2479`), `authLabel` (`:2745-2747`), `codeText`, `outcomeClass`,
  `durationText` (`:3788-3807`), `statusClass`, `statusLabel`, `STATUS_TEXT` (from inside the `CompletionView` range).
- `src/renderer/response/completion-view.tsx` (new) — `CompletionView` and `HeaderTable` (`:2840-2976` minus the
  status helpers).
- `src/renderer/response/body-view.tsx` (new) — `textDecoder` (`:128`) and `BodyText`, `bodyKey`, `BodyBoundary`,
  `View`, `InlineBodyText`, `languageOf`, `BOM_NOTE`, `BodyViewLabel`, `MonacoBody`, `appendToModel`, `PagedBodyText`
  (`:2977-3347`). Only `BodyText` is exported.
- `src/renderer/response/parts-list.tsx` (new) — `boundaryOf`, `isMultipart` (`:2164-2169`), `PartsOutcome`,
  `scanInline`, `PartsList` (`:2191-2270`).
- `src/renderer/response/responses-strip.tsx` (new) — `ResponsesStrip`, `ResponseChip` (`:2749-2839`).
- `src/renderer/response/result-view.tsx` (new) — `ResultView`, `Picked`, `pickedText` (`:2487-2563`).
- `src/renderer/app.tsx` — the ranges above removed by a script that cut whole declarations (4673 → 3873 lines); imports
  the moved names back; the now-unused imports of `./monaco`, `sizeText`, `Row`, `Component`, `ErrorInfo`,
  `CompletionDoc`, `StoredBody`, `../core/body-format` and `../core/multipart` removed. No moved code was edited.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit
tsc --noEmit: 0 errors
oxlint: 0 warnings; oxfmt: All matched files use the correct format.
 Test Files  20 passed (20)
      Tests  553 passed (553)

$ npm run test:e2e
  168 passed (2.0m)
$ git diff --stat e2e/
(no output)

$ grep -nE "function (ResultView|CompletionView|ResponsesStrip|ResponseChip|HeaderTable|BodyText|PagedBodyText|PartsList)\b" src/renderer/app.tsx
(no output, exit 1)
$ grep -rnE "from '\.\./app'|from '\./app'" src/renderer/response src/renderer/request
(no output, exit 1)
```

PASS — the response pieces live under `src/renderer/response/`, nothing there imports `app.tsx`, and the full e2e suite
passes with no spec edited.

**Drift:** decision — the plan put `statusClass`, `statusLabel` and `STATUS_TEXT` in `completion-view.tsx`; they went
to `call-text.ts`, because `outcomeClass` (in the leaf) calls `statusClass`, and the leaf must not import a component
module. The plan listed `outcome` for `call-text.ts`; it stays in `app.tsx`, because only `HistoryRow` uses it
(`app.tsx`, aria-label of the row). `boundaryOf`, `isMultipart` and `textDecoder` moved with their only users
(`isMultipart` is also imported back by `App`), as the plan's "and their helpers" allows.

## Phase 2 — the response header looks like screens 01 and 09 in the workspace and the call record: pill with a dot, icons, a Body tab with its kind; in the workspace a Recorded chip with the call id

- **Executor:** lz-build → routed to lz-e2e
- **Status:** in-progress

**Routed:** the risk beyond styling is the Recorded chip naming a different call from the response shown (a picked
response), observable only in the assembled app (plan.md recommends lz-e2e; T2.10 is an e2e-tier row). Run
`/lz-e2e response-panel`. Carry plan review W1 (the scenario learns each call's id from the call record breadcrumb).
Phase 3 is lz-build; phase 4 is lz-e2e; phases 5 and 6 are lz-build.

## Phase 2 — the response header looks like screens 01 and 09 in the workspace and the call record: pill with a dot, icons, a Body tab with its kind; in the workspace a Recorded chip with the call id

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Risk (gate):** the Recorded chip names a different call from the response on screen after a response is picked from
the strip, so the id a user copies points at another record. Visible only in the assembled app (T2.10, e2e tier). The
icons, dot and Body-kind label are styling (T3.2, manual) and got no scenario of their own.

**Changed**
- `src/renderer/response/completion-view.tsx` — lucide `Timer` and `FileText` before duration and size, `Lock` and
  `#<shortId(recordId)>` in the Recorded chip (test id `response-recorded`), an optional `recordId` prop, the Body tab
  count `JSON` / `XML` / `Text` from `bodyKind(headers)`. Icon names read from design nodes under `Lmi81` (`timer`,
  `file-text`, `lock`). The pill's dot already existed (`.status-pill::before`).
- `src/renderer/response/result-view.tsx` — passes `picked.sendId` for a picked response, else `result.send._id`. The
  not-recorded branch passes none.
- `src/index.css` — `.response-header .meta` with icon gap, `.recorded-chip` as a flex row, `.record-id` mono at 60%.
- `e2e/responses.spec.ts` — new scenario "the Recorded chip shows the id of the call on screen, and of a response
  picked from the strip", on `/recorded-<Date.now()>`; each id is read from its call record breadcrumb, waiting until
  the breadcrumb no longer shows the previous call (plan review W1).
- `e2e/shell.spec.ts:236` — `{ name: 'Body', exact: true }` → `{ name: /^Body / }`, as the plan named.
- `context/changes/response-panel/shot-phase2-workspace.png`, `shot-phase2-call-record.png` — from a throwaway spec on
  the test database, deleted after the run.

**Verification**

Before the behaviour (chip with no id):
```
$ npx playwright test e2e/responses.spec.ts -g "Recorded chip"
    Error: expect(locator).toContainText(expected) failed
    Expected substring: "#39bf79…a0c3"
    Error: element(s) not found
    > 250 |   await expect(recorded()).toContainText(newer);
  1 failed
```
(The run before that failed at the scenario's own id read, which took the first call's breadcrumb twice; fixed with the
`not.toHaveText(previous)` wait.)

With the behaviour:
```
$ npm run build && npx playwright test e2e/responses.spec.ts e2e/shell.spec.ts e2e/bodies.spec.ts
  ✘ e2e/shell.spec.ts:212:5 › each call opened shows its response body first, whichever tab the last one was left on
    Error: element(s) not found          (tab 'Body' exact; the name is now "Body JSON")
# after porting shell.spec.ts:236
  25 passed (17.8s)
```

Mutation, `recordId={result.send._id}` for a picked response too (standing rule "Show each test red…"):
```
$ npx playwright test e2e/responses.spec.ts -g "Recorded chip"
    Error: expect(locator).toContainText(expected) failed
    Expected substring: "#dc7547…8516"
    Received string:    "Recorded · 12/8/2026, 10:02:56 PM#fd964c…5356"
    > 256 |   await expect(recorded()).toContainText(older);
  1 failed
```
Restored, rebuilt:
```
$ npx playwright test e2e/responses.spec.ts --repeat-each=3
  21 passed (9.2s)
$ npm run typecheck && npm run lint
0 errors, 0 warnings, format clean
```

Observation: `shot-phase2-workspace.png` and `shot-phase2-call-record.png` against design node `Lmi81` — pill with dot
"201 Created", timer + "7 ms", file icon + "52 B", Recorded chip with lock and "#387ea5…da92" in the workspace, no id in
the call record; tab "Body JSON". The date reads in the browser's locale ("12/8/2026, 10:03:29 PM"); the design shows
"8 Nov 2026, 14:32:07".

PASS — the chip names the call on screen, including a picked one, shown red with the id taken from the result; 7
scenarios × 3 runs clean.

**Drift:** none

## Phase 3 — Pretty / Raw sits on the response tab row in the workspace and the call record; the call record's request body keeps it above the body

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Gate (step 1, A1)**

```
$ grep -rn "name: 'Pretty'\|name: 'Raw'" e2e/
(no output — support.ts passes the name as a variable; A4 holds)
```
The unstyled switch and its `-view` marker were portaled into an unstyled slot on `CompletionView`'s tab row, with view
state left inside `InlineBodyText` and `PagedBodyText`:
```
$ npm run build && npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts
  13 passed (15.5s)
```
The 13 include T2.9 `bodies.spec.ts:193`, the paged and Load more bodies `:288`, `:362`, `:416`, `:441`, the request
body switch in `:84`, and the four body-safety cases. A1 holds in this renderer; the fallback was not needed.

**Changed**
- `src/renderer/response/body-view.tsx` — `BodyText`, `InlineBodyText`, `PagedBodyText` and `BodyViewLabel` take
  `controls: HTMLElement | null`; `BodyViewLabel` renders the switch through `createPortal` when it is set, and inline
  otherwise; the marker sentence gets `sr-only` when portaled. The byte order mark note left the marker for a new
  `BomNote` above the editor (test id `<testId>-bom`), for every kind of body. A raw-kind body renders no `-view`
  marker at all (plan review 2, W2).
- `src/renderer/response/completion-view.tsx` — the tablist is wrapped in `.tab-row` with a `.tab-controls` slot held
  through a callback ref in state, `hidden` while the Body tab is not selected; the slot is passed to the response
  `BodyText` only (the request column's `BodyText` in `CallPanel` passes none).
- `src/index.css` — `.tab-controls` (right end, `display: none` when hidden), the segment styling inside it, `.body-note`.
  The existing `.tab-row` rule from the request side is reused.
- `e2e/bodies.spec.ts` — new scenario "on the response tab row, Pretty / Raw hides with the Body tab, and the byte
  order mark note stays above the body" (a run-unique `/bom-<Date.now()>` path; JSON body starting with `'﻿'`,
  escaped).
- `context/changes/response-panel/shot-phase3-workspace.png`, `shot-phase3-call-record.png` — throwaway spec, deleted.

**Verification**

```
$ npm run build && npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts e2e/send-and-record.spec.ts e2e/shell.spec.ts
  24 passed (18.3s)
```

Mutation A, `BomNote` returns nothing:
```
    Error: expect(locator).toContainText(expected) failed
    Expected substring: "byte order mark"
    Error: element(s) not found
    > 499 |   await expect(result.getByTestId('response-body-bom')).toContainText(
  1 failed
```
The failing line is the assertion on the note itself, reached after the status assertion passed; the note element is
the behaviour, so "not found" is its absence, not a missing setup step.

Mutation B, the slot without `hidden`:
```
    Error: expect(locator).toBeHidden() failed
    Expected: hidden
    Received: visible
    > 506 |   await expect(pretty).toBeHidden();
  1 failed
```
Restored, rebuilt:
```
$ npx playwright test e2e/bodies.spec.ts -g "tab row|T2.9" --repeat-each=3
  9 passed (6.4s)
$ npm run typecheck && npm run lint
0 errors, 0 warnings, format clean
```

Observation: `shot-phase3-workspace.png` and `shot-phase3-call-record.png` against design node `Tabs` under `nGDU3` —
"Body JSON", "Headers 5", spacer, Pretty / Raw segment at the right end of the tab row with Pretty raised; the call
record's response column the same; its request column unchanged.

PASS — the switch sits on the tab row and hides with its panel; T2.9 and the paged bodies hold; both mechanisms shown red.

**Drift:** none

## Phase 4 — a "Request as sent" tab shows the request of the response on screen, including a picked one

- **Executor:** lz-build → routed to lz-e2e
- **Status:** in-progress

**Routed:** the risk is showing another call's request under a response after a pick (T2.10, e2e tier), observable
only in the assembled app; plan.md recommends lz-e2e. Run `/lz-e2e response-panel`. Phases 5 and 6 are lz-build.

## Phase 4 — a "Request as sent" tab shows the request of the response on screen, including a picked one

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Risk (gate):** after a user picks an older response from the strip, "Request as sent" shows the request of the call
just sent instead of the picked call's, so the headers or body read next to a response belong to another call. UI
state only, no lower layer (T2.10, e2e tier). The extraction of `RequestAsSent` from the call record is covered by the
existing call-record specs (`bodies.spec.ts`, `multipart.spec.ts` locate `call-request-*`), not by a new scenario.

**Changed**
- `src/renderer/response/request-as-sent.tsx` (new) — `RequestAsSent({request, testIdPrefix})`: headers label and
  table, the parts list for multipart, the body or "No body was sent with this request"; the content of the call
  record's column, moved unchanged.
- `src/renderer/app.tsx` — `CallPanel` renders `<RequestAsSent request={call.send.request} testIdPrefix="call-request"/>`
  in its column (test ids unchanged); `pickResponse` keeps `send: call.send` in the picked state; the now-unused
  `BodyText`, `HeaderTable`, `PartsList` imports and the `body` destructure removed.
- `src/renderer/response/parts-list.tsx` — `PartsList` takes `testId` (was the literal `call-request-parts`).
- `src/renderer/response/result-view.tsx` — `Picked.send?: SendDoc`; passes `picked.send?.request` for a picked response,
  else `result.send.request`; the not-recorded branch passes none.
- `src/renderer/response/completion-view.tsx` — optional `request`; a third tab "Request as sent <header count>" when
  given; its panel (`aria-label="Request as sent"`, prefix `sent-request`) mounts on first selection and stays mounted.
- `src/index.css` — the call column's small-caps `.label` rule also applies inside response tab panels.
- `e2e/responses.spec.ts` — new scenario "Request as sent shows the request of the response on screen, also after
  picking another from the strip" on `/sent-<Date.now()>`, sending `X-Run: one` then `X-Run: two`; the header row is
  removed in `finally`.
- `context/foundation/test-strategy.md` — T2.10's cell names the two `responses.spec.ts` scenarios (phases 2 and 4);
  `revised:` line added (standing rule "Update a test-strategy row's coverage cell…").
- `context/changes/response-panel/shot-phase4-request-as-sent.png` — throwaway spec, deleted.

**Verification**

Before the behaviour:
```
$ npx playwright test e2e/responses.spec.ts -g "Request as sent shows"
    Test timeout of 60000ms exceeded.       (the "Request as sent" tab does not exist; the click waits)
  1 failed
```

Mutation, `request={result.send.request}` for a picked response too:
```
    Error: expect(locator).toContainText(expected) failed
    Expected substring: "one"
    Received string:    "host: 127.0.0.1:65516connection: keep-aliveX-Run: two"
    > 284 |     await expect(sent()).toContainText('one');
  1 failed
```
Restored, rebuilt:
```
$ npm run build && npx playwright test e2e/responses.spec.ts e2e/bodies.spec.ts e2e/multipart.spec.ts
  30 passed (22.0s)
$ npx playwright test e2e/responses.spec.ts --repeat-each=3
  24 passed (10.2s)
$ npm run typecheck && npm run lint
0 errors, 0 warnings, format clean
```

Observation: `shot-phase4-request-as-sent.png` — tabs "Body JSON", "Headers 5", "Request as sent 3"; the panel lists
HEADERS · 3 (host, connection, content-length) and "No body was sent with this request". The design draws only the
tab and its count; the panel follows the call record (author, 2026-12-08).

PASS — the tab shows the request of the response on screen, including a picked one, shown red with the request taken
from the result; 8 scenarios × 3 runs clean; call-record specs unchanged and green.

**Drift:** decision — the plan named no CSS change for this phase; the call column's `.label` rule was extended to the
response tab panels so the extracted content reads the same in both places. `PartsList` gained a `testId` prop (the
plan named the prefix only for `RequestAsSent`), so a workspace parts list does not reuse `call-request-parts`.

## Phase 5 — the strip looks like screens 01, 09 and 11: grouped chips with ×, label texts, a Split by auth switch with an auth-key chip, and the outside notice box

- **Executor:** lz-e2e → routed to lz-build
- **Status:** in-progress

**Routed:** a restyle plus one moved notice; split, delete and pick are already covered by `responses.spec.ts`,
`delete.spec.ts`, `environment-history.spec.ts` and `status-filter.spec.ts` (plan.md recommends lz-build). Run
`/lz-build response-panel`. Phase 6 is lz-build.

## Phase 5 — the strip looks like screens 01, 09 and 11: grouped chips with ×, label texts, a Split by auth switch with an auth-key chip, and the outside notice box

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Changed**
- `src/renderer/response/responses-strip.tsx` — the strip is a column: a `.strip-row` (label, chips, then Split by auth
  at the right end, as design node `BEQfy` orders them) and, under it, the outside notice. Each `chip-group` carries
  `data-pressed` and holds the pick button and the × (lucide `X`); both buttons and their names are unchanged. The
  label reads "N kept · delete any you don't need", or "N kept · <auth key> only" when split. "Split by auth" stays a
  `<button aria-pressed>` with a track and knob inside (`aria-hidden`); when on, a `<span class="auth-key">` follows
  with the key and the full `authLabel` as its title. The notice (lucide `EyeOff`) reads "<env> — this call is not in
  <env>" and "It was sent to <host>. The strip lists the <env> responses of <METHOD> <path>; choose All environments to
  see every one." New exported type `Outside`.
- `src/renderer/response/call-text.ts` — `authKey(auth)`: "no auth", a value of 16 characters or fewer whole, else the
  scheme (when the value has one within its first 12 characters) and "…" with the last four characters.
- `src/renderer/response/call-text.test.ts` (new) — 4 cases for `authKey`.
- `src/renderer/app.tsx` — `resultOutside` is an `Outside`: the environment name, `hostOf(url) || url` (A6 fallback),
  the method and `requestKeyOf(...).path`; imports `Outside`.
- `src/index.css` — `.responses-strip` as a column; `.strip-row` takes the old row rule (shared with
  `.other-responses`); `.chip-group` as one bordered chip, tinted with `data-pressed`; the inner buttons borderless;
  `.strip-split`, `.strip-toggle` with `.switch` / `.knob` (accent when pressed), `.auth-key`, `.strip-notice` (amber
  `#fbbf2414` box, `--warn` icon and first line). The old pressed-toggle styling is replaced.
- `e2e/environment-history.spec.ts:170` — one added assertion: the strip contains "It was sent to <z host>. The strip
  lists the Y responses of GET /api/orders".
- `e2e/responses.spec.ts:189` — `toContainText('Cookie: session=x')` → `toContainText('session=x only')` (the strip
  names the kept auth by its key, as screen 09 does; the call record still names the header, `:196`).
- `context/changes/response-panel/shot-phase5-{strip,split,outside}.png` — throwaway spec on the test database, deleted.

**Verification**

```
$ npm run build && npx playwright test e2e/responses.spec.ts e2e/environment-history.spec.ts e2e/delete.spec.ts e2e/status-filter.spec.ts e2e/history-grouping.spec.ts
  36 passed (28.0s)
$ npx vitest run --project unit src/renderer/response/call-text.test.ts
      Tests  4 passed (4)
$ npm run typecheck && npm run lint
0 errors, 0 warnings, format clean
```

Observation, against design nodes `BEQfy` (09), the strip of `nGDU3` (01) and card `nn2ww` (11):
- `shot-phase5-strip.png` — "Responses to this request / 3 kept · delete any you don't need", three bordered chips with
  dot, code, time, duration and × inside, the shown one tinted; the switch off at the right end.
- `shot-phase5-split.png` — "3 kept · Bearer …a91f only", switch on in accent, key chip "Bearer …a91f". A first
  version with `authLabel` in both places ("Authorization: Bearer eyJhb…a91f only") overflowed the 1052 px row and
  clipped the key chip; that is why `authKey` exists.
- `shot-phase5-outside.png` — amber box under the row with the eye-off icon, "staging — this call is not in staging"
  and "It was sent to 127.0.0.1:50466. The strip lists the staging responses of POST /api/orders-…; choose All
  environments to see every one."

PASS — the strip matches the three designs; split, delete, pick and environment specs green.

**Drift:** decision — the plan said the label reads "N kept · <authLabel> only" and the key chip shows
`authLabel(auth)`; both show `authKey(auth)` instead, because `authLabel` overflowed the row at the app's width (see
the observation) and screen 09 writes the key without the header. This added `authKey` with a unit test and ported one
assertion (`responses.spec.ts:189`), neither named in the plan. Split by auth moved from before the chips to the
row's right end, as the design orders it.

## Phase 6 — screens matched, gates green, records updated

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Changed**
- `context/changes/response-panel/design/{nGDU3,drbb3,nn2ww}.png` — design exports (Pencil `Export`, scale 1) of the
  screen 01 response, the screen 09 response and the screen 11 card "Call outside the selected environment".
- `context/changes/response-panel/shot-01-response.png`, `shot-09-response.png`, `shot-02-call-response.png` — one run
  of a throwaway spec on the test database (three POSTs with the design's JSON body and a Bearer header; split on for
  09; the call record of a 201 for 02), deleted after the run. `shot-phase5-outside.png` stands for the screen 11 card.
- `context/foundation/roadmap.md` — slice 4: "built 2026-12-08, in review".
- `context/foundation/test-strategy.md` — checked: T2.10's cell and the `revised:` line from phase 4 are present.
- `e2e/bodies.spec.ts:490` — the phase 3 scenario's body held a literal U+FEFF; replaced with the escape `'﻿'`
  (standing rule "Write invisible characters in source as escapes"). The bytes sent are the same.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
tsc: 0 errors
oxfmt: All matched files use the correct format. (oxlint 0 warnings)
 Test Files  21 passed (21)
      Tests  557 passed (557)
 Test Files  16 passed (16)
      Tests  449 passed (449)
  171 passed (2.1m)                      (includes body-safety.spec.ts: no CSP violation)

$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
e2e/bodies.spec.ts                       (first run: the literal at :490)
# after the fix
(no output, exit 1)
$ npx playwright test e2e/bodies.spec.ts -g "tab row"
  1 passed (1.4s)
```

Observation, `shot-09-response.png` against `design/drbb3.png`: response heading, "201 Created" pill with dot, timer and
file icons, Recorded chip with lock and `#d1d5ba…fe26`; "3 kept · Bearer …a91f only"; three bordered chips (201 tinted,
201, 500) with × inside; switch on with "Bearer …a91f"; tabs "Body JSON", "Headers 5", "Request as sent 4"; Pretty / Raw
at the tab row's right end; the numbered JSON editor. Differences: the date and times follow the browser locale
("12/8/2026, 10:36:49 PM" against "8 Nov 2026, 14:32:07"); the formatter puts nested objects on their own lines where
the design keeps them inline; the design's Request as sent tab shows no count in 09 and "3" in 01. `shot-01-response.png`
against `design/nGDU3.png`: the same without split, "3 kept · delete any you don't need", no "Postman would keep only
the last one" note (left out, author). `shot-02-call-response.png`: the call record's response column with the same
header (no id in the chip) and tab row.

PASS — all five gates green, the byte search clean, the screenshots beside the design exports for the author's
judgement (M3 exit criterion 1). `app.tsx` is 3875 lines (4673 at the start of the change).

**Drift:** decision — the plan named no edit to `e2e/bodies.spec.ts` in this phase; the byte search found the phase 3
literal and it was fixed here. Third incident of the class in the standing rule (agent file write), caught by the
rule's check.

## Review fixes — review.md F1

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-08
- **Finished:** 2026-12-08

**Changed**
- `src/index.css` — the plain `.strip-toggle` rules are back as they were before phase 5 (border, `padding: 0 10px`,
  radius 6px; pressed: `--accent-soft` background, `--accent` border), and `.strip-toggle` is back in the
  `flex-shrink: 0` list. The switch rules (borderless button, `.switch`, `.knob`, hover, pressed track and knob) apply
  only under `.responses-strip`. The History sidebar's Split by auth (`app.tsx:2826`, slice 7) is the bordered
  pressed toggle again; the strip's switch is unchanged.
- `context/changes/response-panel/shot-f1-history-before-{off,on}.png`, `shot-f1-history-{off,on}.png`,
  `shot-f1-strip-{off,on}.png` — throwaway spec on the test database (`e2e/zz-shot.spec.ts`), deleted after the run.

**Verification**

Before the fix (build of the phase 6 code), `shot-f1-history-before-off.png` and `-on.png`: "Split by auth" as plain
text with no border, off and on differing only by text colour. This confirms F1.

After:
```
$ npm run build && SHOT_DIR=… npx playwright test e2e/zz-shot.spec.ts
  1 passed (2.0s)
$ npm run typecheck && npm run lint
tsc --noEmit: 0 errors
All matched files use the correct format.
$ npx playwright test e2e/responses.spec.ts e2e/environment-history.spec.ts e2e/delete.spec.ts e2e/status-filter.spec.ts e2e/history-grouping.spec.ts
  36 passed (28.4s)
```

Observation: `shot-f1-history-off.png` shows a bordered "Split by auth"; `shot-f1-history-on.png` the accent border and
tint. `shot-f1-strip-off.png` / `-on.png` show the strip's switch as in phase 5 (track grey when off, accent when on,
"no auth only" label when split).

PASS — the History button looks as it did before the change; the strip's switch is unchanged; the strip, History and
environment specs are green.

**Drift:** none

## Code review fixes — /code-review pass 1, items 1–5 (2026-12-09)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

Author's triage: fix 1–5, accept 6 ("Body JSON" over an empty body).

**Changed**
- Item 1 (pre-existing) — `src/renderer/response/completion-view.tsx`: `CompletionView` takes `recorded` (default
  true) and draws no Recorded chip when it is false; `result-view.tsx` passes `recorded={false}` in the not-ok branch
  (a response received but NOT recorded). New scenario in `e2e/responses.spec.ts`, "a response that was received but
  not recorded shows no Recorded chip": `stubOperation` answers `channels.send` with `{ ok: false, error: { kind:
  'not-recorded' }, completion }` around the real response, on a run-unique path.
- Item 2 — `HeaderTable` moved to new `src/renderer/response/header-table.tsx`; `completion-view.tsx` and
  `request-as-sent.tsx` import it from there and no longer import each other.
- Item 3 — `src/renderer/response/call-text.ts`: `authKey` names only known Authorization schemes (Bearer, Basic,
  Digest, Token, Negotiate, NTLM, Hawk, AWS4-HMAC-SHA256); any other first word is part of the credential. A Cookie
  header is written "Cookie …"; the credential's last four characters are shown only from 12 characters on. The key
  chip's `title` is the header name, no longer `authLabel` (which showed values up to 24 characters whole).
  `call-text.test.ts` rewritten for these cases. `e2e/responses.spec.ts:190` ported from `'session=x only'` to
  `'1 kept · Cookie … only'`, plus `not.toContainText('session=x')`.
- Item 4 — `src/renderer/app.tsx`: the stray `ignoreBOM` comment removed; `body-view.tsx` carries it above
  `textDecoder`. `app.tsx` is 3874 lines.
- Item 5 — `call-text.ts`: `msText(ms)` is the one duration format; `durationText` and the response header use it, so
  a 1500 ms response reads "1.5 s" in both. Unit case in `call-text.test.ts`.

**Verification**

Item 3, red runs (standing rule "Show each test red…"), each restored and `cmp` clean afterwards:
```
A — the last four shown for any length:
     × shows no character of a short credential
Expected: "Basic …"
Received: "Basic …cjpw"
      Tests  1 failed | 5 passed (6)
B — any first word of up to 12 characters read as a scheme:
     × treats an unknown first word as part of the credential
Expected: "…abcd"
Received: "hunter2 …abcd"
      Tests  1 failed | 5 passed (6)
C — B, and a cookie's first pair read as a scheme too:
     × never shows the first pairs of a cookie header
Expected: "Cookie …1234"
Received: "sid=abc; …1234"
      Tests  3 failed | 3 passed (6)
restored: Tests  6 passed (6)
```

Item 1, red run with `recorded={false}` removed from `result-view.tsx`:
```
$ npm run build && npx playwright test e2e/responses.spec.ts -g "not recorded"
    Error: expect(locator).toHaveCount(expected) failed
    Expected: 0
    Received: 1
    > 315 |     await expect(result.getByTestId('response-recorded')).toHaveCount(0);
  1 failed
```
Restored, then:
```
$ npx playwright test e2e/responses.spec.ts --repeat-each=3
  27 passed (11.5s)

$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
tsc --noEmit: 0 errors
All matched files use the correct format.
 Test Files  21 passed (21)
      Tests  559 passed (559)
 Test Files  1 failed | 15 passed (16)
      Tests  1 failed | 448 passed (449)
   × src/core/curl.int.test.ts > T2.4 … > a command at the limit sends — Test timed out in 5000ms
  172 passed (2.1m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```

The integration failure is outside this change: `src/core/` has no change in the diff, the test passes in 6902 ms with
`--testTimeout 60000`, and it fails the same way on `main` (temporary worktree at `aa9354d`, removed afterwards):
```
 × |integration| src/core/curl.int.test.ts > T2.4 — a command too long for a shell is refused > a command at the limit sends 5012ms
```
It passed in phase 6 (449 of 449) on 2026-12-08. `/usr/bin/curl` reports `curl 8.7.1 (x86_64-apple-darwin26.0)`;
load average 3.2 at the run. Not fixed here; named for the author.

Item 5 has no red run of its own: `msText` is display text and its unit case compares exact output.

PASS — items 1–5 fixed; the new mechanisms (no chip when not recorded; `authKey` hiding short credentials and cookie
pairs) shown red; e2e 172 of 172; unit green; one integration timeout that reproduces on `main`.

**Drift:** decision — the code review's fixes changed what phase 5 shipped: the strip writes a short or cookie auth as
"Cookie …" or "<scheme> …" in place of the value (screen 09 draws only a long Bearer token), and one more
`responses.spec.ts` assertion was ported. Item 1 added a scenario and a `recorded` prop the plan did not name; it
fixes a pre-existing state the plan put out of scope (screen 03 states), at the author's request.

## Code review fixes — /code-review pass 2, items 4 and 5 (2026-12-09)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

Author's triage: fix 4 and 5; 1 left for slice 10 (network-error view, Out of scope in plan.md); 2 left for slices 5
and 7 (pre-existing, History and call record); 3 and 6 disputed (see review.md).

**Changed**
- Item 4 — `src/renderer/response/responses-strip.tsx`: with Split by auth on, the outside notice reads "… The strip
  lists the <env> responses of <METHOD> <path> sent with <authKey>; …". `e2e/environment-history.spec.ts`, scenario
  "the strip and Other responses …": Split by auth on asserts "… of GET /api/orders sent with no auth;", off again
  asserts no "sent with".
- Item 5 — `src/renderer/response/call-text.ts`: `sentTo(url)`, the host of an absolute address, else the address
  without its query and fragment; `app.tsx`'s `resultOutside` uses it in place of `hostOf(url) || url` (A6's fallback).
  Two unit cases in `call-text.test.ts`.

**Verification**

Item 5, red run with `return host || url;`:
```
     × shows an address that does not parse without its query and fragment
Expected: "example.com/x"
Received: "example.com/x?api_key=SECRET#frag"
      Tests  1 failed | 7 passed (8)
```
Item 4, red run with the "sent with" text removed from the notice:
```
$ npm run build && npx playwright test e2e/environment-history.spec.ts -g "strip and Other"
    Expected substring: "The strip lists the Y responses of GET /api/orders sent with no auth;"
    Received string:    "…It was sent to 127.0.0.1:52276. The strip lists the Y responses of GET /api/orders; choose All environments to see every one."
    > 180 |   await expect(strip()).toContainText(
  1 failed
```
Both restored (`cmp` clean), rebuilt:
```
$ npx playwright test e2e/environment-history.spec.ts e2e/responses.spec.ts --repeat-each=3
  48 passed (24.6s)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
tsc --noEmit: 0 errors
All matched files use the correct format.
 Test Files  21 passed (21)
      Tests  561 passed (561)
     × a command at the limit sends 5004ms
      Tests  1 failed | 448 passed (449)
  172 passed (2.0m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```
The integration failure is the `curl.int.test.ts` timeout recorded in the previous entry; it reproduces on `main`.

PASS — items 4 and 5 fixed and shown red; unit and e2e green; the one integration timeout is outside this change.

**Drift:** decision — A6's fallback (the full URL when the host cannot be read) is replaced by the URL without its
query and fragment, at the code review's request.

## Code review fixes — /code-review pass 3, items 1, 2 and 4 (2026-12-09)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

Author's triage: fix 1, 2 and 4; accept 3 ("no auth only" with a "no auth" chip, the wording the label had before
this change).

**Changed**
- Item 1 — `src/renderer/response/call-text.ts`: `sentTo`'s fallback for an address with no host also drops user
  info up to an `@` before the first `/` (`user:pass@example.com/x` → `example.com/x`). Unit case in
  `call-text.test.ts`.
- Item 2 — `call-text.ts`: `msText` rounds before choosing the unit (999.7 ms → "1.0 s"). Unit case added.
- Item 4 — `src/renderer/response/body-view.tsx`: the comment on `InlineBodyText` says only the decoded and formatted
  text are memoized, and the component itself re-renders.

**Verification**

Red runs, each restored (`cmp` clean):
```
1 — the user info kept:
     × shows an address with no host without its user info
Expected: "example.com/x"
Received: "user:pass@example.com/x"
      Tests  1 failed | 8 passed (9)
2 — the unit chosen before rounding:
     × writes milliseconds below one second and seconds from there
Expected: "1.0 s"
Received: "1000 ms"
      Tests  1 failed | 8 passed (9)
```
```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
tsc --noEmit: 0 errors
All matched files use the correct format.
 Test Files  21 passed (21)
      Tests  562 passed (562)
      Tests  449 passed (449)
  172 passed (2.1m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output, exit 1)
```
`curl.int.test.ts` "a command at the limit sends" passed in this run; it timed out in the two runs before (and on
`main`), so it is timing-dependent on this machine, not fixed.

PASS — items 1, 2 and 4 fixed, 1 and 2 shown red; all five gates green.

**Drift:** none
