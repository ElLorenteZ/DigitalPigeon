---
change_id: call-record
status: draft
produced-by: lz-plan
created: 2026-12-09
updated: 2026-12-09
revision: 1 — after lz-plan-review (1 blocking, 2 worth fixing), 2026-12-09
inputs: [change.md, design screen 02 (Pencil, read 2026-12-09), code read 2026-12-09]
---

# Plan: Restyle the call record as screen 02 — action row, chips, other responses, stacked response

## Approach

Move first, then restyle, as `request-editors` and `response-panel` did. Phase 1 moves `CallPanel`, `CurlView`,
`stateText` and the `Opened` type out of `src/renderer/app.tsx` (`app.tsx:93`, `:2149`, `:2194-2384`) into
`src/renderer/call/`, with no behaviour change and no spec edited. Later phases change the record from the top down:
header (breadcrumb as the one way back, request line, chips, actions), the other responses row and the hint, then the
response column.

The response column reuses `CompletionView` with a `layout: 'tabs' | 'stacked'` prop. `'stacked'` draws screen 02's
response panel: "HEADERS · n" and the header table, then "BODY" with Pretty / Raw at the right of that label, through
the same `controls` slot the workspace tab row uses (`body-view.tsx:169-211`). No status row, no tabs: the record's
chip row already carries status and duration.

Agent decisions under the author's session instruction (2026-12-09, "don't ask me"), each following the design:
- D1 — The breadcrumb replaces "Back to the request" / "Back to the results" (roadmap decision for slice 5). Its first
  crumb is a button: "History" when the call was opened from the workspace, "Search results" when opened from search.
  The crumb row is drawn by the call view itself (`app.tsx` `.call-view`), above `CallPanel`, so it is there while a
  call loads and after a failed open (`app.tsx:816-829` sets `opened` to null with the view still `'call'`).
- D2 — Action names follow screen 02: "Copy as curl", "Edit & resend", "Resend exactly", "Delete", with the design's
  icons (`terminal`, `pencil`, `rotate-ccw`, `trash-2`). Specs are ported.
- D3 — The id follows the design: `#672e04b1…c3a9`, 8 + 4 characters (`shortId`, shared with the workspace's
  Recorded chip, which then matches the breadcrumb). `request/form-origin.tsx:14` keeps its own 6 + 4 copy for the
  edit banner; it imports the shared one instead.
- D4 — The auth chip and the other responses label use `authKey` ("Authorization: Bearer …a91f"), not the design's
  "Bearer eyJh…a91f": `response-panel` code review showed that the head of a credential is a secret
  (`roadmap.md`, "Carried into later slices").
- D5 — The "From saved request" chip, not drawn, stays: it is shipped behaviour (slice M2) and M3 adds no removal.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Restyle in place, move in the last phase | Every phase would touch `app.tsx`; a regression from the move could not be told from one from the restyle (`response-panel` record, section 2). |
| A separate stacked response component for the record | Two components for the same status, body and paging; `CompletionView` already holds the body view and its `controls` slot. |
| Keep "Back to the request" beside the breadcrumb | Two ways back; the roadmap's slice 5 outcome is "one way back (breadcrumb)". |
| Accessible names kept ("Replay", "Edit") with new visible text | Breaks label-in-name (visible text must be part of the accessible name); porting ~40 locators is the cost `workspace-shell` already paid once. |

## Out of scope

- Workspace "Back to the call" button (screen 01 area, not the record).
- The ERR (network-error) record states: slice 10.
- History group names' `authLabel`: slice 7.
- `src/core/`, `src/server/`, `src/shared/`.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | `CallPanel` depends on `app.tsx` only through `Opened`, `CurlView`, `CurlOutcome`, `stateText`, `shortId`, `authOf` and imports that already live in other files. | Phase 1 moves more. | no — `npm run typecheck` in Phase 1 settles it. |
| A2 | `BodyText`'s `controls` slot works outside a tab row (a label row that is always shown). | Pretty / Raw does not appear in the record. | no — Phase 4's ported `bodies.spec.ts` call-record cases use `showBodyView` on `panel()`. |
| A3 | No spec reads the sent time from `call-request-line`. | A spec breaks in Phase 2. | no — grep found none; full suite runs. |

## Phases

| # | Goal | Executor | Verified by |
|---|---|---|---|
| 1 | `CallPanel` and its helpers live in `src/renderer/call/` | lz-build | typecheck, lint, unit, full e2e, no spec in the diff, no `call/` file imports `app.tsx` |
| 2 | Header as screen 02: breadcrumb way back, request line, chip row, action row | lz-e2e | ported specs; new scenario: breadcrumb returns to the request with typed text kept, and to search results when opened there; auth chip shows no credential head (red with `abbreviate`) |
| 3 | Other responses label with `authKey`; hint with icon | lz-e2e | `responses.spec.ts` Split scenario asserts the label shows no credential head (red with `authLabel`) |
| 4 | Response column stacked: headers, then body with Pretty / Raw | lz-e2e | `bodies.spec.ts`, `shell.spec.ts` (ported), new scenario: record shows headers and body together, Pretty / Raw switches the body |
| 5 | Screen 02 beside the app; all gates | lz-build | screenshot + design export in this folder; unit, integration, e2e; byte search |

### Phase 1 — Move

`src/renderer/call/call-panel.tsx`: `CallPanel`, `stateText`, `Opened`; `src/renderer/call/curl-view.tsx`:
`CurlView` (with `CurlOutcome` if it is declared in `app.tsx`). `shortId` already lives in `response/call-text.ts`.

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:e2e
$ rg -l "from '\.\./app'" src/renderer/call     # no output
$ git diff --stat main -- e2e                     # no output
```

### Phase 2 — Header

Breadcrumb `History › Call #<shortId>` with the first crumb a `<button>` (D1), the request line as method badge and
URL, chips with icons in screen 02's order (status, state, duration, `Sent <date>`, `Immutable record`,
`env: <name>`, saved request, auth), actions as D2. The `.back` button in `.call-view` is replaced by the crumb row there (D1); `showRequest`
(`e2e/support.ts:310`) clicks the crumb. A failed open shows the crumb with the error: asserted in
`open-call-failures.spec.ts`. Scenario in `e2e/shell.spec.ts` replaces the "Back to the request" one;
a red run with the auth chip on `abbreviate`.

### Phase 3 — Other responses and hint

Label `Other responses to GET /path · Bearer …a91f` under split; hint with the `info` icon.

### Phase 4 — Stacked response column

`CompletionView layout="stacked"`; the record passes it. `shell.spec.ts:212` ("each call opened shows its response
body first…") is replaced: with no tabs, the risk it covered (a tab choice carried to the next call) is gone; the new
scenario asserts headers and body both shown for two calls in turn.

### Phase 5 — Screenshots and gates

Screenshot of the record from an e2e run on the test database beside a PNG export of `aJeTB > WAjul`, in this folder.
`test-strategy.md` coverage cells updated for the scenarios added or ported in Phases 2–4.

```
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support    # no output
```

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Renamed actions break many specs | high | low | Ported in Phase 2 with the full suite run |
| Breadcrumb as a button confuses "History" with the sidebar tab | low | low | Sidebar tab is role `tab`; spec locates the crumb inside `call-panel` |
| Stacked body inside a panel loses paging (Load more) | medium | high | Phase 4 runs `bodies.spec.ts` call-record paging cases |

## For the reviewer

**Revision 1 (2026-12-09), after `lz-plan-review`:** the crumb row moves to the call view so a failed open keeps a way
back (blocking); the edit banner's id uses the shared `shortId`; Phase 5 updates `test-strategy.md` cells.
