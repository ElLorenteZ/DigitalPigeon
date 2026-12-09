---
change_id: response-panel
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: Restyle the workspace response panel — status header, chips, Request as sent tab, Split by auth

## Phase 1 — Response components and `PartsList` live in `src/renderer/response/`; app unchanged

- **Executor:** lz-build
- **Status:** done — integration and e2e passed on a machine with MongoDB (Verification, last block)
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed**
- `src/renderer/app.tsx` — 4,673 → 3,841 lines. The blocks below removed; imports added from `./call-text` and
  `./response/*`; 18 imports left unused by the move removed (`monaco`, `setModel`, `useBodyEditor`, `sizeText`,
  `Row`, `Component`, `ErrorInfo`, `CompletionDoc`, `StoredBody`, `StoredFile`, `BodyFormatter`, `BodyKind`,
  `bodyKind`, `createFormatter`, `PartSummary`, `createPartScanner`, `multipartBoundary`, `BODY_PAGE_BYTES`).
  `CallPanel`, `stateText`, `shortId`, the hooks (`useResponses`, `usePreference`, …) and `Picked` state stay.
- `src/renderer/call-text.ts` (new) — `textDecoder`, `boundaryOf`, `isMultipart`, `abbreviate`, `authLabel`,
  `ReadableCall`, `parsedUrl`, `pathOf`, `hostOf`, `codeText`, `outcomeClass`, `durationText`, and (drift, below)
  `statusClass`, `statusLabel`, `STATUS_TEXT`. Imports only `src/core/` and `src/shared/`.
- `src/renderer/response/parts-list.tsx` (new) — `readWholeBody` (also imported by `app.tsx` for Edit),
  `PartsOutcome`, `scanInline`, `PartsList`.
- `src/renderer/response/result-view.tsx` (new) — `ResultView`, `Picked`, `pickedText`.
- `src/renderer/response/responses-strip.tsx` (new) — `ResponsesStrip`, `ResponseChip`.
- `src/renderer/response/completion-view.tsx` (new) — `CompletionView`.
- `src/renderer/response/header-table.tsx` (new) — `HeaderTable`.
- `src/renderer/response/body-text.tsx` (new) — `BodyText` through `PagedBodyText` (`bodyKey`, `BodyBoundary`,
  `InlineBodyText`, `BodyViewLabel`, `MonacoBody`, `appendToModel`, …).
- No file under `e2e/`, `src/core/`, `src/server/` or `src/shared/` changed. No test id, class name or accessible
  name changed.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit
All matched files use the correct format.
 Test Files  20 passed (20)
      Tests  553 passed (553)
exit=0
```

```
$ rg -l "from '\.\./app'" src/renderer/response src/renderer/call-text.ts
(no output; rg exit 1)
$ git diff --stat aa9354d -- e2e
(no output)
$ wc -l src/renderer/app.tsx
3841 src/renderer/app.tsx
```

Move-only check (not in the plan; added as evidence that nothing but placement changed): the original `app.tsx`
against the new `app.tsx` + `call-text.ts` + `response/*.tsx`, with import statements, whitespace and the `export`
keyword removed, compared as character multisets:

```
char multiset equal: True
only in orig: {}
only in new: {}
```

Runtime load check (not in the plan): `npm run build`, then the built server on port 4390 with no Mongo
credentials, opened in Chrome through Playwright with `securitypolicyviolation`, console errors and page errors
recorded:

```
Send visible; status bar line: not configured — Create /tmp/smoke/cfg/DigitalPigeon/config.json
problems: []
```

Gates that need MongoDB — **not passed, not runnable here:**

```
$ npm run test:integration
[integration setup] MongoDB is not reachable on 127.0.0.1:27017. Start it with `docker compose up -d mongo` …
exit=1
$ npx playwright test e2e/smoke.spec.ts        (npm run test:e2e not run in full for the same reason)
MongoServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017
```

`docker compose up -d mongo` fails in this workspace: the registry is refused by the network allowlist
(`registry-1.docker.io … Forbidden (agent proxy: no rule or network setting allows this host)`), and
`fastdl.mongodb.org` is refused the same way.

PARTIAL — typecheck, lint, unit, the no-import check, the e2e-untouched check, the move-only comparison and a
CSP-clean load of the built UI pass. `npm run test:integration` and `npm run test:e2e` have not run against this
code. The phase stays `in-progress` until both pass on a machine with MongoDB.

**Drift:** decision — the plan put `statusClass`, `statusLabel` and `STATUS_TEXT` in `response/completion-view.tsx` →
they are in `call-text.ts`, because `outcomeClass` (History and the strip) calls `statusClass`, and leaving it in
`completion-view.tsx` made `call-text.ts → completion-view.tsx → body-text.tsx → call-text.ts` a cycle.
`completion-view.tsx` and `app.tsx` import them from `call-text.ts`.

**Drift:** decision — two edits made after code review, at the author's request ("fix 2 and 5", "fix 1 and 2"), so
phase 1 is no longer move-only and the character-multiset check above no longer holds for the code on disk:
- `statusClass` maps 1xx to `info`, not `ok` (`|| status < 200`). A 101 or 103 was drawn green like a 2xx. Covered
  by the new `src/renderer/call-text.test.ts`, shown failing first (`Expected: "info"`, `Received: "ok"`).
- Comments only: `app.tsx` line 1 no longer lists the response view; the comment above `InlineBodyText` says only
  the decoded and formatted text are memoized, not the component.

Gates rerun after those edits, with MongoDB up (`docker compose up -d mongo`):

```
$ npm run typecheck && npm run lint && npm run test:unit
 Test Files  21 passed (21)
      Tests  554 passed (554)
$ npm run test:integration
 Test Files  16 passed (16)
      Tests  449 passed (449)
$ npm run test:e2e
  168 passed (2.0m)
```

PASS — the PARTIAL above is closed.

## Phase 2 — Workspace response header as screen 01

- **Executor:** lz-build → routed to lz-e2e
- **Status:** in-progress

**Routed:** the risk is which record id the header shows after a pick, which only the assembled UI shows
(plan: "Executor: lz-e2e"). Run `/lz-e2e response-panel` to execute it.

## Phase 2 — Workspace response header as screen 01

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risk:** after a response is picked from the strip, the Recorded chip names the last send's call instead of the
picked one, so the id on screen points at a different record from the body shown. Only the assembled UI joins the
pick, the chip and the call record's breadcrumb.

**Changed**
- `src/renderer/response/completion-view.tsx` — props `place: 'workspace' | 'record'` and `recordId?`. For
  `'workspace'`: `Timer` and `FileText` icons in the two meta spans, `Lock` in the Recorded chip, and
  `#<shortId(recordId)>` in a `.record-id` span. Icons are `aria-hidden`. The chip has `data-testid="response-recorded"`.
- `src/renderer/response/result-view.tsx` — passes `place="workspace"` and `recordId={picked ? picked.sendId :
  result.send._id}`. The not-ok branch (response received, not recorded) passes `place="workspace"` and no `recordId`.
- `src/renderer/app.tsx` — `CallPanel` passes `place="record"`; `shortId` moved out (below).
- `src/renderer/call-text.ts` — `shortId`.
- `src/index.css` — `.response-header .meta` and `.recorded-chip` lay out icon and text inline; `.record-id`.
- `e2e/responses.spec.ts` — new scenario "the Recorded chip shows the id of the call on screen, also for a picked
  response". It sends `/record-id?n=1` (201) and `/record-id?n=2` (200), picks the older one, and compares each id
  in the chip with the breadcrumb of the same call opened from History. Calls are picked by their own path and
  status, not by position (standing rule on reading History).

**Verification**

```
$ npx playwright test e2e/responses.spec.ts -g "Recorded chip" --repeat-each=3
  3 passed (4.5s)
```

Red run, `recordId={result.send._id}` (the pick ignored):

```
    Error: expect(locator).not.toContainText(expected) failed
    Expected substring: not "#9f8381…1b46"
    Received string: "Recorded · 12/9/2026, 1:05:09 PM#9f8381…1b46"
    > 237 |   await expect(recorded).not.toContainText(`#${newer}`);
  1 failed
```

The first green runs failed at the second breadcrumb read: the call record shows the previous call until the next
one loads. The helper now waits for `call-request-line` to show the call asked for before reading the breadcrumb.

```
$ npm run typecheck && npm run lint && npm run test:unit
      Tests  554 passed (554)
$ npm run test:e2e
  169 passed (2.0m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

PASS.

**Drift:** decision — `shortId` moved from `app.tsx` to `call-text.ts`. The plan has `CompletionView` show
`shortId(recordId)`, and a `response/` file cannot import `app.tsx` (plan Phase 1). The call record's DOM changes by
one attribute (`data-testid="response-recorded"` on its chip); its meta spans and chip become `inline-flex` with no
icon, so they look the same.

## Phase 3 — "Request as sent" tab, with Body and Headers counts

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** new `response/request-as-sent.tsx` (`CallPanel`'s column and the workspace tab share it; test ids
`<prefix>-headers`, `-parts`, `-body`); `PartsList` takes `testId`; `Picked.request` set from `getCall`;
`CompletionView` (workspace) adds the Body kind count and a Request as sent tab whose panel mounts on first
selection; new scenario in `e2e/responses.spec.ts` (T2.10).

**Verification**

```
$ npx playwright test e2e/responses.spec.ts -g "Request as sent shows" --repeat-each=3
  3 passed (5.0s)
red 1 (result.send.request for a pick):
    Expected substring: "run-1"
    Received string:    "host: 127.0.0.1:59020connection: keep-aliveX-Run: run-2"
red 2 (latestPick guard removed):
    Expected substring: "run-2"
    Received string:    "host: 127.0.0.1:59174connection: keep-aliveX-Run: run-1"
$ npm run typecheck && npm run lint && npm run test:unit
      Tests  554 passed (554)
$ npm run test:e2e
  170 passed (2.0m)
```

PASS. `test-strategy.md` T2.10 cell not updated: superseded (below).

**Drift:** decision — the Request as sent panel mounts on first selection (not in the plan), so a stored request body
is read only when asked for.

## Superseded — 2026-12-09

`main` already holds all of `response-panel` (PR #22, archived at `context/archive/response-panel/`). On the author's
instruction to merge this PR, the merge keeps `main`'s version of every file and adds only the 1xx status colour fix
with its test. Phases 2–3 above remain in this branch's history; phases 4–7 are not run here.
