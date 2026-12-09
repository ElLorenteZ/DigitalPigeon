---
change_id: response-panel
status: draft
produced-by: lz-plan
created: 2026-12-08
updated: 2026-12-08
revision: 2 — plan review 2026-12-08: CompletionView is shared, the call record's response column changes with it (author, B1); portal gate as phase 3 step 1 with the fallback's reach stated (B2); run-unique paths in new scenarios (W1); network-error header put out of scope (W2); BOM note asserted (W3)
inputs: [change.md, research.md]
---

# Plan: Restyle the workspace response panel as screens 01 and 09, and move it out of app.tsx

## Approach

First, the response pieces move out of `app.tsx` into `src/renderer/response/` without changing behaviour. This is one
step, checked by "e2e green with no spec edited", as in `request-editors` phase 1. The pieces that move:
- `ResultView`, `CompletionView`, `ResponsesStrip`, `ResponseChip`, `HeaderTable`, `PartsList` and the body views
  (`BodyText`, `InlineBodyText`, `PagedBodyText`, `MonacoBody`, `BodyViewLabel`, `BodyBoundary`);
- the helpers they share with History, search and the call record (`codeText`, `outcomeClass`, `durationText`,
  `statusClass`, `statusLabel`, `authLabel`, `abbreviate`, `shortId`), which go to a leaf module so that nothing under
  `response/` imports `app.tsx` (research Q1).

`CallPanel` (slice 5), `useResponses`, `usePreference` and the History components stay in `app.tsx`. They import the
moved pieces back.

**The call record's response column changes with the workspace** (author, 2026-12-08: "Change both now").
`CompletionView` is one component mounted by `ResultView` and by `CallPanel` (`app.tsx:2459`, `heading={false}`).
The header, the Body-kind tab and Pretty/Raw on the tab row therefore appear in both places from phase 2 on. Screens
01 and 02 draw the same response; slice 5 then restyles only the call record's own layout (action row, chips,
columns, breadcrumb). Each phase reruns the call-record specs that locate these pieces: `shell.spec.ts:229-237`
(`call-panel` Response tablist) and `bodies.spec.ts` (`panel()` response and request bodies).

Every visual change then lands in the new files, and each phase ports the e2e locators it breaks. Accessible names
and test ids stay the same where the design allows: `responses-strip`, `response-status`, `response-body`, the
`Response` tablist, `Split by auth` (a button with `aria-pressed`) and `Delete response …`. Research Q4 lists the
specs that depend on them.

**Pretty / Raw on the tab row.** The view state stays where it is, inside `InlineBodyText` and `PagedBodyText`
(`app.tsx:3058-3061`, `:3195-3196`). Those components already reset the view for each new body and rebuild paged
models on a switch. `BodyText` gains an optional slot element. When the slot is given, `BodyViewLabel` renders its
control into the slot with a React portal. `CompletionView` passes its slot to its response body, so this applies to
the workspace and to the call record's response column. The call record's request column (`call-request-body`)
passes no slot and renders as it does today. The `<testId>-view` marker goes with the buttons into the slot, so `showBodyView` (`e2e/support.ts:72-81`)
still finds the buttons next to it. The byte order mark note stays visible above the editor.

**Request as sent.** The call record's "Request as sent" column content (headers table, multipart parts list, body;
`app.tsx:2425-2450`) is extracted into one `RequestAsSent` component. The call record and a new third tab in
`CompletionView` both use it (author, 2026-12-08: "Same as call record"). For a response picked from the strip, the
tab shows that call's request: `Picked` keeps the `send` that `pigeon.getCall` already returns
(`app.tsx:1147-1157`). The panel mounts the first time the tab is chosen and stays mounted after that. This keeps a
stored request body from being read for every response.

**Decisions taken in this session (author, 2026-12-08):**
- the "Postman would keep only the last one" note is left out;
- Split by auth shows on every strip as a switch, with an auth-key chip when it is on;
- Request as sent renders what the call record renders;
- the Recorded chip shows the call's id, `shortId(send._id)`, the id the call record's breadcrumb shows.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Lift Pretty/Raw state into `CompletionView` and make the body views controlled | `PagedBodyText` rebuilds its Monaco model from decoded pages on a switch through `viewRef` (`app.tsx:3191-3196`). A controlled prop needs an effect to replay that, and the reset per body (`:3058`) would move to every parent, including the call record's request column. More code changes in components that already pass T2.9. Kept as the fallback if phase 3's gate fails. |
| Gate the restyle behind a prop only the workspace passes, leaving the call record as it is until slice 5 | The author chose to change both now (2026-12-08). A gated component has two looks until slice 5 flips the prop, and every phase would test both. |
| Position the existing `BodyViewLabel` onto the tab row with CSS | It depends on the tab row's height and on the body view's place in the DOM. It breaks when the strip wraps, and screen readers still read the control after the tabs. |
| Make Split by auth `role="switch"` with `aria-checked` | It breaks `responses.spec.ts:183` and the chip filter at `:50`. The author chose to keep the button role. |
| Put the × inside the chip as one element | That nests a button inside a button, or merges pick and delete into one control. The chip locator (`responses.spec.ts:50`) and `Delete response …` (`delete.spec.ts`) rely on two sibling buttons. The design is matched visually instead: one bordered group holds both buttons. |
| Mount the Request as sent panel always, like Body and Headers | A third `BodyText` per response means a second Monaco model and, for a stored body, page reads that nobody asked for. |
| Show the response's own id (`completion._id`) in the Recorded chip | The author chose the call's id, which matches the call record. |
| Move the outside notice out of the strip element | `environment-history.spec.ts:156, 170, 173` look for it inside `responses-strip`. The design draws it under the chips, so it goes in as a second row inside the same element. |

## Out of scope

- The call record's own layout (slice 5): its action row, chip row, columns and breadcrumb. Its response column
  changes with `CompletionView` (author, 2026-12-08); its request column changes only by the `RequestAsSent`
  extraction and keeps Pretty/Raw above its body (no slot). The call record shows no id in the Recorded chip; its
  breadcrumb already names the call.
- The network-error header of `CompletionView` (`app.tsx:2853-2866`: pill with the error code, no Recorded chip, no
  tabs). It is a screen 03 state and goes to slice 10 with the others; phase 1 moves it unchanged.
- The "Postman would keep only the last one" note (author, 2026-12-08).
- The History sidebar's own "Split by auth" button (`app.tsx:3602`, slice 7). Only the strip's control is restyled.
- In flight, not recorded, network error and delete-with-undo states of the response area (screen 03, slice 10).
  Their markup moves in phase 1 but is not restyled.
- KB units: `sizeText` keeps B / KiB / MiB (`request-editors` record §3).
- A Pretty/Raw control for a raw-kind body (plain text). There is nothing to switch, so none is shown, as today
  (`app.tsx:3108-3114`). The Body tab's count reads "Text" for such a body.
- Any change in `src/core/`, `src/server/` or `src/shared/`.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | A React portal into a slot element held in state (callback ref) renders the Pretty/Raw buttons on the tab row. Each body view keeps its own state. No CSP or Monaco interaction: the portal moves only plain buttons. | Phase 3 stops at its step 1 gate. The fallback (controlled view state) changes `InlineBodyText` and `PagedBodyText`, which also render the call record's request body (`bodies.spec.ts:95, 103, 135`); taking it is a plan revision, not a silent switch. | yes. Partly verified: React portals are standard; the gate in phase 3 step 1 checks it in this renderer, with paged bodies, before any styling. |
| A2 | `pigeon.getCall` returns `send` for every readable call (`CallDetailSchema`, `src/shared/ipc-contract.ts:532-537`), so a picked response's request needs no new operation. | Phase 4 needs a contract change, outside the boundary. | yes, verified by reading |
| A3 | `shortId(send._id)` gives the design's "#672e…a91f" shape (`app.tsx:2474`) | Cosmetic only | no, verified by reading |
| A4 | No spec locates a body view's Pretty/Raw buttons except through `showBodyView` or the `-view` test id (`bodies.spec.ts:95, 109, 218, 311`; `body-safety.spec.ts:104`) | A spec breaks in phase 3 and is ported there | no. Phase 3 greps `name: 'Pretty'` and `'Raw'` in `e2e/` first. |
| A5 | An auth-key chip that is not a button does not change the strip's button set (`responses.spec.ts:50`) | The chip filter picks it up. Fix: render the key as a `<span>`. | no |
| A6 | The host in "It was sent to <host>" can be read from `result.send.request.url` with `new URL(...).host`. A stored URL is always absolute (it was sent). | The notice shows the full URL instead (fallback in code). | no |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The response pieces live in `src/renderer/response/`, and nothing changes for the user | `app.tsx`, new `src/renderer/response/*` | lz-build | 4 gates + full e2e with no spec edited + 2 greps |
| 2 | The response header looks like screens 01 and 09 in the workspace and the call record: pill with a dot, icons, a Body tab with its kind; in the workspace a Recorded chip with the call id | `response/completion-view.tsx`, `response/result-view.tsx`, `src/index.css`, `e2e/responses.spec.ts`, `e2e/shell.spec.ts` | lz-e2e | `npx playwright test e2e/responses.spec.ts e2e/shell.spec.ts e2e/bodies.spec.ts`, shown red with the id taken from the result |
| 3 | Pretty / Raw sits on the response tab row in the workspace and the call record; the call record's request body keeps it above the body | `response/body-view.tsx`, `response/completion-view.tsx`, `src/index.css`, `e2e/support.ts` if needed, `e2e/bodies.spec.ts` | lz-build | gate: `npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts`; then those plus `send-and-record.spec.ts`, `shell.spec.ts` |
| 4 | A "Request as sent" tab shows the request of the response on screen, including a picked one | new `response/request-as-sent.tsx`, `CallPanel` (`app.tsx:2425-2450`), `completion-view.tsx`, `result-view.tsx`, `Picked`/`pickResponse` (`app.tsx:1137-1180`, `:2546`), `e2e/responses.spec.ts`, `test-strategy.md` T2.10 | lz-e2e | `npx playwright test e2e/responses.spec.ts`, shown red without `send` in `Picked` |
| 5 | The strip looks like screens 01, 09 and 11: grouped chips with ×, label texts, a Split by auth switch with an auth-key chip, and the outside notice box | `response/responses-strip.tsx`, `src/index.css`, `e2e/environment-history.spec.ts`, `e2e/responses.spec.ts` | lz-build | `npx playwright test e2e/responses.spec.ts e2e/environment-history.spec.ts e2e/delete.spec.ts e2e/status-filter.spec.ts` |
| 6 | Screens 01 and 09 are matched, all gates are green, and the records are updated | `context/changes/response-panel/shot-*.png`, `roadmap.md`, `test-strategy.md` | lz-build | the five gates in AGENTS.md; byte search; screenshots beside the design |

### Phase 1 — the response pieces live in `src/renderer/response/`, and nothing changes for the user

**Changes:** Move from `app.tsx`, with exports and imports adjusted and no edits to the code itself:

| From (`app.tsx`) | To |
|---|---|
| `CompletionView`, `statusClass`, `statusLabel`, `STATUS_TEXT`, `HeaderTable` (`:2842-2976`) | `response/completion-view.tsx` |
| `BodyText`, `bodyKey`, `InlineBodyText`, `BodyViewLabel`, `BOM_NOTE`, `MonacoBody`, `appendToModel`, `PagedBodyText`, `BodyBoundary` and their helpers (`:2978-3348`) | `response/body-view.tsx` |
| `PartsList`, `scanInline`, `PartsOutcome` (`:2191-2270`) | `response/parts-list.tsx` |
| `ResponsesStrip`, `ResponseChip` (`:2751-2840`) | `response/responses-strip.tsx` |
| `ResultView`, `Picked`, `pickedText` (`:2487-2564`) | `response/result-view.tsx` |
| `ReadableCall`, `codeText`, `outcomeClass`, `outcome`, `durationText`, `authLabel`, `abbreviate`, `shortId` | `response/call-text.ts`, a leaf with no component imports |

The exact line ranges are re-read at build time; the ranges above come from research Q1.

**Verification:**

```
$ npm run typecheck && npm run lint && npm run test:unit
expected: all pass
$ npm run test:e2e
expected: full suite passes; git diff --stat e2e/ is empty
$ grep -nE "function (ResultView|CompletionView|ResponsesStrip|ResponseChip|HeaderTable|BodyText|PagedBodyText|PartsList)\b" src/renderer/app.tsx
expected: no output
$ grep -rnE "from '\.\./app'|from '\./app'" src/renderer/response src/renderer/request
expected: no output
```

**Done when:** all four give the expected result and no e2e spec changed; `app.tsx` is shorter by the moved ranges.

**Executor:** lz-build. A refactor with no behaviour change; the existing suite is the safety net.

### Phase 2 — the response header looks like screens 01 and 09, in the workspace and the call record

**Changes:**
- `completion-view.tsx`:
  - the status pill gains the dot;
  - duration and size get lucide icons (the icon names are read from design nodes `Meta 142 ms` and `Meta 412 B`
    under `Lmi81`);
  - the Recorded chip gets its icon, "Recorded · <completedAt>" and a mono id `#<shortId(recordId)>`;
  - the Body tab shows a count of "JSON", "XML" or "Text" from `bodyKind(headers)`.
- `CompletionView` gains an optional `recordId`. The call record passes none (Out of scope); its header otherwise
  changes like the workspace's.
- `result-view.tsx` passes `picked.sendId` for a picked response and `result.send._id` for the call just sent. A
  `not-recorded` result has no record and shows no id.
- Styles go in `src/index.css`. The tab name changes from `Body` to `Body JSON`: check `shell.spec.ts:236`
  (`name: 'Body', exact: true`) and port it to `/^Body/` if it breaks.

New scenario in `e2e/responses.spec.ts`, on a path unique to the run (for example `/recorded-<Date.now()>`), so the
strip holds exactly the two calls it sends (standing rule "Read History in a scenario only when…"; the strip lists
every call to a method and path, `app.tsx:2566`):
1. Send twice.
2. The Recorded chip shows the newest call's short id, read from its History row or the call record breadcrumb.
3. Pick the chip that is not pressed.
4. The Recorded chip shows that call's id.

Run it once with `result-view.tsx` passing `result.send._id` for a picked response too, and record the failing
assertion (standing rule "Show each test red…").

**Verification:**

```
$ npm run build && npx playwright test e2e/responses.spec.ts e2e/shell.spec.ts e2e/bodies.spec.ts
expected: passes; red at the picked-id assertion with the mutation
```

**Done when:** the three specs are green, the red run is recorded in `progress.md`, and screenshots of the header in
the workspace and in the call record sit beside design node `Lmi81`.

**Executor:** lz-e2e. The only risk beyond styling is showing the wrong call's id, which is visible only in the
assembled app.

### Phase 3 — Pretty / Raw sits on the response tab row

**Step 1, the gate (A1), before any styling:**
1. `grep -rn "name: 'Pretty'\|name: 'Raw'" e2e/` shows only `support.ts` (A4).
2. Portal the bare, unstyled buttons and the `-view` marker into an unstyled slot on `CompletionView`'s tab row.
3. Run `npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts`. This covers T2.9 (`bodies.spec.ts:193`), the
   call record's paged response body with Load more (`:300-330`) and the request body's inline switch (`:95-141`).
4. If any of them fails because of the portal, stop. Record the failure in `progress.md` and return to `/lz-plan
   revise`. The fallback rewrites view state in components the call record's request column shares, so it is not
   taken silently.

**Changes after the gate:**
- `body-view.tsx`: `BodyText`, `InlineBodyText` and `PagedBodyText` accept an optional `controls: HTMLElement | null`.
  `BodyViewLabel` renders the Pretty / Raw buttons and the `<testId>-view` marker into it through `createPortal` when it
  is set, and inline when it is not. The byte order mark note stays above the editor in both cases. The sentence
  "Pretty-printed for reading; Raw shows the recorded text." stays the marker's text, styled visually hidden on the
  tab row: it is read out, and `bodies.spec.ts` asserts on the marker's `data-view`, not its text.
- `completion-view.tsx`: the tab row gets a spacer and a slot element, held through a callback ref in state, and passes
  it to its response `BodyText` (workspace and call record alike). The slot carries `hidden` while the Body tab is not selected, so the portaled
  control hides with its panel; the slot element itself stays mounted, so the portal target never changes.

- The byte order mark note (`BOM_NOTE`, `app.tsx:3089-3091`) leaves the `-view` marker and is rendered above the
  editor as its own element with test id `<testId>-bom`. New assertion in `e2e/bodies.spec.ts`: a JSON response whose
  body starts with `'\uFEFF'` (escaped, standing rule "Write invisible characters…") shows the note in the workspace
  result. Run it once with the note's render removed and record the failing assertion.

**Verification:**

```
$ npm run build && npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts e2e/send-and-record.spec.ts e2e/shell.spec.ts
expected: passes, including T2.9, the call record's paged response body, the request body switch and the BOM note;
red at the BOM-note assertion with the mutation
```

Observation: in the workspace and the call record's response column, the Pretty / Raw control is on the tab row,
right-aligned. The call record's request column shows it above its body as before. With the Headers tab selected, the
control is hidden together with its body panel.

**Done when:** the gate passed (recorded), the four specs are green, the BOM red run is recorded, and a screenshot of
the tab row matches design node `Tabs` under `nGDU3`.

**Executor:** lz-build. The work is wiring: the existing T2.9 and body-safety scenarios cover the risk, and a new test
would repeat them.

### Phase 4 — a "Request as sent" tab shows the request of the response on screen

**Changes:**
- New `response/request-as-sent.tsx`: `RequestAsSent({request, testIdPrefix})` renders the headers table, the parts
  list for multipart, and the body or "No body was sent with this request". This is the content of `CallPanel`'s column
  (`app.tsx:2425-2450`). `CallPanel` uses it with prefix `call-request`, so its test ids do not change.
- `completion-view.tsx`: an optional `request` prop. When it is given, a third tab "Request as sent" appears with the
  request's header count. Its panel mounts on first selection and then stays mounted. It uses prefix `sent-request`.
- `Picked` gains `send` (`app.tsx:2546`); `pickResponse` keeps `call.send` (`:1147-1157`). `ResultView` passes
  `picked.send.request` or `result.send.request`. A `not-recorded` result passes none, so it has no tab.
- `test-strategy.md`: extend T2.10's cell with this scenario and add a `revised:` line (standing rule).

New scenario in `e2e/responses.spec.ts`, on a path unique to the run (W1, as phase 2):
1. Send `POST /sent-<run>` with header `X-Run: one`, then again with `X-Run: two`.
2. Open Request as sent: it lists `X-Run: two`.
3. Pick the chip that is not pressed: it lists `X-Run: one`, and not `two`.

Run it once with `ResultView` always passing `result.send.request`, and record the failing assertion.

**Verification:**

```
$ npm run build && npx playwright test e2e/responses.spec.ts e2e/bodies.spec.ts e2e/multipart.spec.ts
expected: passes; red at the "X-Run: one" assertion with the mutation; call record specs unchanged
```

**Done when:** green and the red run is recorded, the T2.10 cell is updated, and the call record's request column
renders as before (`bodies.spec.ts` and `multipart.spec.ts` locate `call-request-*`).

**Executor:** lz-e2e. The risk is showing another call's request under a response, T2.10, an e2e-tier row.

### Phase 5 — the strip looks like screens 01, 09 and 11

**Changes** (`response/responses-strip.tsx`, `src/index.css`):
- **Chips.** Each `chip-group` is styled as one bordered chip: dot, code, time, duration and the × inside the border,
  with the selected group tinted. The two sibling buttons and their names stay.
- **Label.** "Responses to this request" over "N kept · delete any you don't need" (01). When split, it reads
  "N kept · <authLabel> only" (09).
- **Split by auth.** A switch drawn as a track and thumb inside the same `<button aria-pressed>` "Split by auth".
  When it is on, an auth-key chip (`<span>`, `authLabel(auth)`) follows it. It is shown on every strip (author).
- **Outside notice.** It moves from the label text to a second row inside `responses-strip`: an amber box with an
  eye-off icon, "<env> — this call is not in <env>", and "It was sent to <host>. The strip lists the <env> responses
  of <METHOD> <path>; choose All environments to see every one." The host comes from
  `new URL(result.send.request.url).host` (A6), and the path from `requestKeyOf`. This needs `ResponsesStrip` to
  receive the method, path and host.
- **e2e.** `environment-history.spec.ts:170` gets one added assertion: the strip contains "It was sent to" and the
  capture server's host. Existing assertions keep their text.

**Verification:**

```
$ npm run build && npx playwright test e2e/responses.spec.ts e2e/environment-history.spec.ts e2e/delete.spec.ts e2e/status-filter.spec.ts e2e/history-grouping.spec.ts
expected: passes
```

Observation: screenshots of the strip unsplit (01), split (09) and outside an environment (11 card `nn2ww`), on the
seeded test database.

**Done when:** the five specs are green and the three screenshots are in the change folder.

**Executor:** lz-build. A restyle plus one moved notice. The behaviour (split, delete, pick) is already covered by
the specs listed.

### Phase 6 — screens matched, gates green, records updated

**Changes:**
- Screenshots `shot-01-response.png`, `shot-09-response.png` and `shot-02-call-response.png` (the call record's
  response column, changed with `CompletionView`), plus the phase shots, beside design exports of `nGDU3` and `drbb3`,
  all in the change folder.
- `roadmap.md`: slice 4's status.
- `test-strategy.md`: check that phase 4's update is present.

**Verification:**

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
expected: all pass, no CSP violation recorded (body-safety.spec.ts)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
expected: no output
```

**Done when:** all gates are green, the byte search is clean, and the screenshots are in place for the author's
judgement (M3 exit criterion 1).

**Executor:** lz-build.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| The portal renders the control before the slot exists, or in a stale slot after a re-key, so the buttons vanish | medium | Pretty/Raw unreachable in the workspace | The slot is held in state through a callback ref, so the body re-renders once it exists. T2.9 and `bodies.spec.ts:216` exercise the switch. A1's fallback. |
| The Body tab's new name breaks an exact-name locator | medium | a spec fails | Phase 2 checks `shell.spec.ts:236` |
| A lazily mounted Request as sent panel keeps the previous response's request after a pick | low | the wrong call's request is shown, T2.10 | `CompletionView` is keyed per completion (`app.tsx:2531`), so the panel remounts. Phase 4's scenario is shown red. |
| The phase 1 move changes behaviour through import order (Monaco setup in `monaco.ts`) | low | the editor fails only in the built app | Full e2e in phase 1, with `body-safety.spec.ts` checking the CSP |
| A call-record spec breaks because the shared `CompletionView` changed under it | medium | a spec fails outside the workspace specs | Phases 2 and 3 run `shell.spec.ts` and `bodies.spec.ts`, which locate the call record's response tablist and bodies; phase 6 runs the full suite |
| A full-suite-only failure from History counts in new scenarios | medium | flaky suite | New scenarios use URLs unique to the run (standing rule "Read History in a scenario only when…") |

## For the reviewer

- **The weakest link is still phase 3's portal (A1), now gated in its step 1.** The body views keep their state and only the buttons move. If the
  portal behaves badly with `PagedBodyText`'s asynchronous page reads, the fallback is the controlled-state rewrite
  that this plan rejected, and that rewrite also touches the call record. Check whether the portal hides a
  visible-hidden mismatch: with the Headers tab selected, the body panel is `hidden`, but its portaled control sits on
  the tab row, outside the panel. Phase 3 hides the slot with the same condition; check that nothing else (focus,
  a keyboard user on the tab row) reaches a hidden control.
- Phase 4 changes `CallPanel` (slice 5's component) by extracting its column. Check that this stays a pure extraction.
- Phase 5 keeps two buttons per chip, which differs structurally from the design's one chip. Check whether that is
  acceptable visually.

## References

- `context/changes/response-panel/research.md` — Q1–Q5, all line numbers above
- `context/archive/request-editors/record.md` — move first and alone; helpers to leaf modules; KiB/MiB kept
- `context/archive/responses-strip/record.md` — picked responses and their tagging
- `context/archive/environment-aware-history/` — `resultOutside`
- `context/archive/editor-and-formatting/` — Pretty/Raw per body, Monaco CSP
- `context/foundation/test-strategy.md` T2.9, T2.10, T1.8
- `context/foundation/lessons.md` — "Show each test red…", "Read History in a scenario only when…", "Write invisible
  characters in source as escapes", "Update a test-strategy row's coverage cell…"
