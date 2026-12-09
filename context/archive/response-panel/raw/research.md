---
change_id: response-panel
produced-by: lz-research
questions: 5
updated: 2026-12-08
---

# Research: the workspace response panel against screens 01, 09 and 11

## Questions asked
1. Which components render the workspace response, what does the call record share with them, and what can leave
   `app.tsx` without an import cycle? — **answered**
2. What does the design draw for the response area in screens 01 and 09, element by element, against the app? —
   **answered**
3. Is every value the design shows available in the renderer today, with no change in `src/core/` or `src/server/`? —
   **answered**
4. Which e2e specs locate the response panel, and by which names and test ids? — **answered**
5. Which state cards of screens 03 and 11 belong to the response area, and which belong to slice 10? — **answered**

## Findings

### 1. Components, sharing, and the move

**Answer:** The workspace response is `ResultView` → `CompletionView` (+ `ResponsesStrip` → `ResponseChip` passed in as
`strip`), all in `src/renderer/app.tsx`. The call record (`CallPanel`, slice 5) reuses `CompletionView`,
`ResponseChip`, `HeaderTable`, `BodyText`, `statusClass`, `statusLabel`, `authLabel` and `abbreviate`; History and
search reuse `codeText`, `outcomeClass` and `durationText`. Moving the response pieces to a file that `app.tsx`
imports creates no cycle as long as those helpers move with them or to a leaf module.

**Evidence**
- `src/renderer/app.tsx:2487` — `ResultView({result, picked, deleted, strip})`: the not-recorded / not-sent branch
  (`:2497-2516`), the "deleted, Undo keeps it" branch (`:2518-2525`), the picked-response branch (`:2527-2544`).
- `src/renderer/app.tsx:2842` — `CompletionView({completion, heading, strip})`: response header (`:2872-2887`), strip
  slot (`:2888`), tabs Body / Headers (`:2889-2906`), panels kept mounted (`:2907-2917`). Network-error branch
  `:2853-2866`.
- `src/renderer/app.tsx:2751` — `ResponsesStrip`; label with "N kept", split auth, and the outside notice inline in
  the label text (`:2776-2785`); Split by auth is a pressed button (`:2786-2793`); chip + × pairs (`:2795-2810`).
- `src/renderer/app.tsx:2816` — `ResponseChip`, also used by the call record's other responses (`:2405`).
- `src/renderer/app.tsx:2459` — call record uses `CompletionView` with `heading={false}`; `:2435`, `:2441` use
  `HeaderTable` and `BodyText` for the request column.
- `src/renderer/app.tsx:1567-1594` — the only workspace mount: `ResultView` with the strip, or `NotSentPanel`
  (`src/renderer/request/form-origin.tsx:56`) for an Edit copy.
- Helper users (text search over `app.tsx`): `codeText` 2804, 2833, 3653, 3738, 4237; `outcomeClass` 2832, 3652, 3738,
  4236; `durationText` 2835, 3739, 4239; `authLabel` 2402, 2780, 3630, 3648; `statusClass` 2361, 2876, 3799;
  `HeaderTable` 2435, 2912; `BodyText` 2441, 2915.
- `src/renderer/app.tsx:2566` `useResponses`, `:2718` `usePreference` — hooks the strip's data comes from; also used
  by History groups (`:934`) and the call record (`:956`).
- Prior art: `context/archive/request-editors/record.md` §1 — helpers shared across the move went to leaf modules
  (`form-state.ts`, `text.ts`); nothing under `request/` imports `app.tsx`.

**Verified by:** reading; helper users by text search (`grep -n '\b<name>\b'`), not AST.

**Confidence:** high for the component tree; medium for "no other user" of a helper (text search misses none in a
single file, but a re-export elsewhere was not searched for — none exists, `src/renderer/` has no barrel).

### 2. Design against app

Design nodes: screen 01 `nGDU3` "Response", screen 09 `drbb3` "Response", screen 11 card `nn2ww`. Screens 06, 08 and
10 hold copies (`d88k6`, `m5oBJ`, `EBpva`); 10's is the "Not sent yet" state done in slice 2.

| Element | Design (01 / 09) | App today |
|---|---|---|
| Header | "Response" heading; status pill with a dot ("201 Created"); timer icon + "142 ms"; size icon + "412 B"; spacer; Recorded chip: icon, "Recorded · 8 Nov 2026, 14:32:07", id "#672e…a91f" | Heading, pill without dot (`:2873-2880`), plain `.meta` texts without icons (`:2881-2882`), chip "Recorded · <completedAt>" with no icon and no id (`:2884-2886`) |
| Strip label | "Responses to this request" / "3 kept · delete any you don't need" (01); "3 kept · Bearer …a91f only" (09) | "N kept", " · <auth label>" when split, outside notice appended (`:2777-2784`) |
| Chips | dot, code, time, duration, × icon **inside** the chip; selected chip has a teal tint and border | `ResponseChip` button + a separate `chip-delete` button "×" beside it (`:2795-2810`) |
| Right of strip | 01: "Compare" note with icon, "Postman would keep only the last one". 09: "Split By Auth" — a switch, the text "Split by auth", and an Auth Key chip "Bearer …a91f" | Pressed button "Split by auth" (`:2786-2793`); no auth key chip; no compare note |
| Tabs | Body with count "JSON"; Headers with count "7"; "Request as sent" with count "3"; spacer; Pretty / Raw segmented control **on the tab row** | Body; Headers with count (`:2889-2906`); no Request as sent; Pretty / Raw sits above the editor inside `BodyViewLabel` (`:3095-3138`) with a sentence "Pretty-printed for reading; Raw shows the recorded text." |
| Body | Numbered, coloured editor | `MonacoBody` (`:3141`) — already matches (slice 3b) |
| Outside notice (11, `nn2ww`) | Amber box under the strip, eye-off icon, "staging — this call is not in staging" and a second line "It was sent to localhost:8080. The strip lists the staging responses of POST /api/orders; choose All environments to see every one." | Text appended to the strip label: " · Y — this call is not in Y" (`:2781-2783`) |

**Verified by:** Pencil MCP reads of the nodes above (text and structure, resolved instances); screenshots of
`nGDU3`, `drbb3`, `nn2ww`.

**Confidence:** high.

### 3. Data availability

**Answer:** Every value is in the renderer already. Two need renderer state kept that is now discarded.

**Evidence**
- Record id: `result.send._id` (`SendResultSchema`, `src/shared/ipc-contract.ts:552-557`). The call record shows the
  send id the same way (`shortId(call.send._id)`, `app.tsx:2321`; `shortId` `:2474`). The design's "#672e…a91f" matches
  `shortId`'s 6 + "…" + 4 shape.
- Request as sent for the call just sent: `result.send.request` (method, url, headers, body), the same fields the call
  record renders (`app.tsx:2303`, `:2425-2450`).
- Request as sent for a **picked** response: `pickResponse` calls `pigeon.getCall(sendId)` and keeps only
  `call.completion` and `call.state` (`app.tsx:1147-1157`); `call.send` is dropped. `Picked` has no `send` field
  (`:2546-2552`). Showing the picked call's request needs `send` kept in `Picked` — renderer only.
- "It was sent to <host>": `result.send.request.url` and `result.send.environment` (`app.tsx:892-895` computes
  `resultOutside` from them). The strip's request path: `requestKeyOf(...)` (`:879-882`).
- Body kind label ("JSON"): `bodyKind(headers)` from `src/core/body-format.ts:20`, already imported into the renderer
  (`app.tsx:46`).
- Size: `sizeText` (`src/renderer/text.ts:5`) writes "412 B" for under 1 KiB, KiB / MiB above. `request-editors`
  record §3 kept KiB/MiB for the slice 4 and 5 views.

**Verified by:** reading.

**Confidence:** high.

### 4. e2e locators

**Answer:** Fifteen specs reach into `getByTestId('result')`. The names a restyle can break are: the strip test id and
its text ("N kept", "this call is not in"), the "Split by auth" button role, the "Delete response …" label, the
`response-body` / `response-status` test ids, the Response tablist, and `showBodyView`'s DOM walk.

**Evidence** (text search over `e2e/`)
- `responses-strip`: `responses.spec.ts`, `delete.spec.ts`, `status-filter.spec.ts`, `environment-history.spec.ts`.
- "N kept" via `toContainText`: `responses.spec.ts:68, 86, 181, 188`; `environment-history.spec.ts:155, 174`.
- "this call is not in" / "Y — this call is not in Y": `environment-history.spec.ts:156, 170, 173` — on the **strip**
  locator; a notice moved out of the strip element breaks these.
- `responses.spec.ts:50` — chips are found as strip buttons whose name is not `Delete …` or `Split by auth`; a third
  button kind in the strip (a switch with role `button`, or a compare note button) changes that set.
- `responses.spec.ts:183` — `strip().getByRole('button', { name: 'Split by auth' })`. A `role="switch"` breaks it.
  `history-grouping.spec.ts:37` uses the same name on the History title row, a separate control (`app.tsx:3602`).
- `delete.spec.ts` — `Delete response <code> <time>` (`app.tsx:2804`).
- `shell.spec.ts:228-240` — `getByRole('tablist', { name: 'Response' })` and tabs `/^Headers/`, `Body` exact, in the
  call panel. Adding "Request as sent" keeps these names.
- `e2e/support.ts:72-81` — `showBodyView` finds `<testId>-view`, goes to its **parent** and clicks the Pretty/Raw
  button. Used in `bodies.spec.ts`, `send-and-record.spec.ts:64`, `body-safety.spec.ts:104`. Moving Pretty/Raw to the
  tab row changes that parent.
- `response-status`: `send-and-record.spec.ts`, `responses.spec.ts`. `response-body`: six specs.
- Not located by any spec: `response-headers`, `response-error`, `picked-state`, "Recorded ·", the tabpanel names.

**Verified by:** text search (`grep -rlF`, `grep -n`) over `e2e/`.

**Confidence:** high for the listed strings; a spec that locates by CSS class was not searched for.

### 5. State cards

**Answer:** One card belongs to this slice: screen 11 `nn2ww` "Call outside the selected environment". The response-area
cards of screen 03 are listed for slice 10 in the roadmap.

**Evidence**
- Screen 11 cards (Pencil): `nn2ww` env: scope — this slice. `AXPRb` env: detected ("Recorded under staging · selector
  moved to staging") — a request-bar/selector state, slice 6. `mISrc` status filter — slice 7. Others are Saved,
  template, server and database — not response area.
- Screen 03 cards in the response area: `LWUFq` "Response received, not recorded", `N9CpJ` "Request in flight",
  `PYEaB` "Raw view & byte order mark", `K2Cwzn` "Large body, paged", `JwkXl` "Call deleted, with undo".
  `context/foundation/roadmap.md` slice 10 names in flight, not recorded and delete with undo.
- `PYEaB` draws Pretty / Raw as a segmented control and "Raw: the recorded text." / the BOM note as one line — the same
  control this slice moves to the tab row.

**Verified by:** Pencil MCP text reads of every `State …` node in `hiQXR` and `d7Mff`.

**Confidence:** high.

## What the code does not say

- **Pretty/Raw state lives inside each body view, not in `CompletionView`.** `InlineBodyText` keeps
  `{bytes, view}` (`app.tsx:3058-3061`) so a new body resets to Pretty; `PagedBodyText` keeps its own (`:3182`, label at
  `:3311`) and rebuilds the model from decoded pages on a switch (`:3191`). The same components render the call
  record's request body (`call-request-body`). Putting the control on the tab row means the view state is either lifted
  out of both or the tab row reaches into them; either way the reset-per-body rule (`:3058`) and the paged rebuild must
  survive. T2.9 (`bodies.spec.ts:193`) checks the switch keeps the body in view.
- **A raw-kind body has no switch** (`:3108-3114`). The design's tab row always draws Pretty / Raw; for plain text the
  control would have nothing to switch.
- **The strip slot sits between header and tabs** because `CompletionView` takes it as a prop (`:2888`). When no
  completion is shown (picked loading, deleted), `ResultView` renders the strip alone (`:2523`, `:2534`). Any
  "Request as sent" tab has to account for those branches, which have no tabs.
- **The outside notice shows even with zero responses**: the strip renders when `responses.length > 0 ||
  resultOutside !== undefined` (`app.tsx:1578-1579`), so "0 kept" plus the notice is a reachable state.
- **Body panels stay mounted across tab switches** (`:2907-2917`, comment `:2840-2841`) so Monaco keeps its place. A
  third panel holding another `BodyText` adds a second Monaco model in the workspace.
- **`CompletionView` is keyed by completion id** at each mount (`:2459`, `:2511`, `:2531`), which resets the selected tab
  per response — `shell.spec.ts:228-240` asserts Body is selected again after opening another call.

## Surprises

- The design's chips put × **inside** the chip; the app has two sibling buttons. Merging them into one element would
  nest a button in a button; the e2e chip locator (`responses.spec.ts:50`) relies on them being separate buttons.
- Screen 01 draws "Postman would keep only the last one" beside the strip. It is product copy, not data; whether it
  ships is an author decision (M3 rule: drawn behaviour the app lacks is listed, not built).
- Screen 01 does not draw Split by auth at all; only screen 09 does (as a switch plus an auth-key chip). The app shows
  the toggle on every strip.
- "Request as sent" for a picked response needs `Picked` to keep `call.send`, which `pickResponse` currently drops
  (`app.tsx:1147-1157`).

## Prior art found

- `context/archive/responses-strip/record.md` — the strip, picked responses and their tagging; still holds.
- `context/archive/history-grouping/` — Split by auth and `usePreference('dp.splitByAuth')`; still holds.
- `context/archive/environment-aware-history/` — the outside notice (`resultOutside`); still holds.
- `context/archive/editor-and-formatting/` and `body-code-editor/` — Pretty/Raw per body and the Monaco CSP limits.
- `context/archive/request-editors/record.md` — moving shared helpers to leaf modules to avoid cycles; KiB/MiB kept for
  slices 4 and 5.

## Unanswered

- Which id the Recorded chip shows: the design text "#672e…a91f" is the same string as the call record breadcrumb's,
  which renders `send._id`; the completion has its own `_id`. The design does not say which. The plan or the author
  decides.
- Whether "Request as sent" in the workspace should render exactly the call record's request column (headers table,
  parts list, body) or a lighter view. The design draws only the tab and its count "3" (headers count), not the panel.
- Author decisions for the plan: the "Postman would keep only the last one" note (01); Split by auth as a switch with an
  auth-key chip (09) versus the current button, and whether it shows on screen 01's strip; Pretty/Raw on the tab row
  for a raw-kind body.
