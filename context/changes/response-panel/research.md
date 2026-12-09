---
change_id: response-panel
produced-by: lz-research
questions: 5
updated: 2026-12-09
---

# Research: the workspace response panel against screens 01, 09 and 11

Design read through the Pencil MCP on 2026-12-09 (`~/Documents/digital-pigeon.pen`, nodes cited by id). Code read at
`aa9354d` (PR #21 merged). The live app was not opened; no command was run against a database.

## Questions asked

1. What does the design draw for the workspace response panel in screens 01, 09 and 11? — **answered**
2. Which components render the workspace response today, and which of them the call record (slice 5) also renders? —
   **answered**
3. Is every value the design shows available in the renderer without a change in `src/core/` or `src/server/`? —
   **answered**
4. What design element has no behaviour in the app (a decision for the author, not a build item)? — **answered**
5. Which e2e specs locate the response panel's controls, and by what? — **partially** (text search; specs not run)

## Findings

### 1. What the design draws

**Answer:** Four rows under the request, identical in screens 01, 06, 08, 09 and 10 except for the strip's right end:
response header, responses strip, tab row, body editor. Screen 11 adds one state card for the environment notice.

**Evidence**
- `pyg23 > nGDU3 > Lmi81` (Response Header, 01): heading "Response"; status pill `#4ADE801A` with dot and "201 Created";
  `timer` icon + "142 ms"; `file-text` icon + "412 B"; spacer; Recorded chip (`$accent-soft`) with `lock` icon,
  "Recorded · 8 Nov 2026, 14:32:07" and a second text "#672e…a91f" (fill `#3DD6B599`, 11 px).
- `nGDU3 > b7qfZ` (Responses Strip, 01): label "Responses to this request" with sub-label "3 kept · delete any you
  don't need"; three chips, each holding dot, code, time, duration and an `x` icon inside the chip frame; the
  pressed chip is `$accent-soft` with an `$accent` stroke; right end "Compare" with `git-compare` icon and
  "Postman would keep only the last one". No Split by auth control in 01.
- `cedPq > drbb3 > BEQfy` (Responses Strip, 09): same chips; sub-label "3 kept · Bearer …a91f only"; right end
  "Split By Auth": a switch (`$accent` track, `$accent-ink` knob, drawn on), label "Split by auth", and an "Auth Key"
  chip (`$raised`) reading "Bearer …a91f". No Compare text in 09.
- `nGDU3 > LULoN` (Tabs, 01 and 09): "Body" with count "JSON"; "Headers" with count "7"; "Request as sent" with count
  "3"; spacer; a Pretty / Raw segmented control (`$surface`, selected `$hover`) on the tab row's right end.
- `d7Mff > LrZMT > nn2ww` (11, "Call outside the selected environment", tag `env: scope`): two chips, then a notice box
  with an eye-off icon: "staging — this call is not in staging" (`$warn`) and "It was sent to localhost:8080. The
  strip lists the staging responses of POST /api/orders; choose All environments to see every one." (`$muted`).
- `d7Mff > ochns > AXPRb` ("Full URL recorded under an environment") is the request bar's detected-environment
  notice. It shipped in slice 2 (`request-header-bar`, `e2e/request-header.spec.ts:360`) and is not a response-panel
  state.

**Verified by:** Pencil MCP `execute` (node dump with `resolveInstances`, screenshots of `nGDU3`, `drbb3`, `nn2ww`).

**Confidence:** high for structure and text; medium for spacing and sizes, which were read from low-resolution
screenshots only.

### 2. Components that render the workspace response

**Answer:** `ResultView` → `CompletionView` (header + strip slot + Body/Headers tabs) → `BodyText` →
`InlineBodyText` / `PagedBodyText` → `BodyViewLabel` (Pretty/Raw). The strip is `ResponsesStrip` → `ResponseChip`.
All live in `src/renderer/app.tsx`. `CompletionView`, `BodyText`, `HeaderTable`, `ResponseChip`, `statusClass` and
`statusLabel` are also rendered by the call record.

**Evidence**
- `src/renderer/app.tsx:2487` `ResultView` — chooses between the not-sent / not-recorded error, the held-for-delete
  text, a picked response, and the result.
- `src/renderer/app.tsx:2842` `CompletionView` — header row (`h2` "Response", `status-pill`, two `.meta` spans,
  `recorded-chip` with `completedAt` only, no id, no icons), then `{strip}`, then a `tablist` "Response" with Body and
  Headers. Tab state is local (`useState<'body' | 'headers'>`), panels stay mounted.
- `src/renderer/app.tsx:2459-2463` — `CallPanel` renders `<CompletionView heading={false} />` in its Response column.
  A change to `CompletionView` changes the call record unless it is parameterised.
- `src/renderer/app.tsx:2405` — `CallPanel` renders `ResponseChip` for "Other responses".
- `src/renderer/app.tsx:2751` `ResponsesStrip` — label with "N kept", the auth label when split, and
  `" · X — this call is not in X"` appended to the same span; a `strip-toggle` button with `aria-pressed`; each chip
  in a `chip-group` with a sibling `chip-delete` button "×".
- `src/renderer/app.tsx:3095` `BodyViewLabel` — Pretty/Raw buttons plus the sentence "Pretty-printed for reading; Raw
  shows the recorded text." inside the body area, not on the tab row. View state is held per body inside
  `InlineBodyText` (`:3049`, reset when the bytes change) and `PagedBodyText` (`:3182`, `useState` + `useRef`).
- `src/renderer/app.tsx:1564-1595` — the workspace mounts `ResultView` with the strip passed as a node; the strip shows
  when there are responses or `resultOutside` is set.
- Icons: `lucide-react` 1.88.0 (`package.json`), already used under `src/renderer/request/` (e.g.
  `request-bar.tsx:7`). The design's icons (`timer`, `file-text`, `lock`, `x`, `git-compare`, eye-off) are Lucide names.
- Styles: `src/index.css:1086-1136` (response header, pill, recorded chip), `:1176-1198` (body view),
  `:1390-1454` (strip, chips), `:684-733` (tabs).

**Verified by:** text search (`rg`) and reading.

**Confidence:** high.

### 3. Is every value available in the renderer?

**Answer:** Yes, except one value for a picked response. No `src/core/` or `src/server/` change is needed.

**Evidence**
- Record id: `result.send._id` is in the renderer (`SendResultSchema`, `src/shared/ipc-contract.ts:553-557`).
  `shortId` (`app.tsx:2474`) formats it as 6 + "…" + 4; the design draws 4 + "…" + 4 (`#672e…a91f`). The call record's
  breadcrumb uses `shortId(call.send._id)` (`app.tsx:2321`).
- Body kind for the Body tab's count ("JSON"): `bodyKind(headers)` from `src/core/body-format.ts:20`, already imported
  by the renderer (`app.tsx:2997`). Importing it is allowed: the rule restricts `undici` and `mongodb`, not `src/core/`.
- Request as sent for the result: `result.send.request` (method, url, headers, body). The call record already renders
  it with `HeaderTable` + `PartsList` + `BodyText` (`app.tsx:2427-2452`).
- Request as sent for a **picked** response: not held. `Picked` (`app.tsx:2546`) keeps `completion` only;
  `pickResponse` (`app.tsx:1137`) receives the whole call from `pigeon.getCall` and drops `call.send`. Keeping it is a
  renderer change.
- Auth key for the Split by auth chip: `resultAuth` from `authOf(result.send.request.headers)` (`app.tsx:874`);
  `abbreviate` (`app.tsx:2478`) gives 12 + "…" + 4. The design shows "Bearer …a91f" (scheme + last 4).
- Environment notice: `resultOutside` (`app.tsx:894`) gives the selected environment's name. The notice's second line
  needs where the call was sent ("localhost:8080") and the request path: `result.send.request.url` and
  `requestKeyOf` (`app.tsx:879`) provide both.

**Verified by:** reading; `rg` for each symbol.

**Confidence:** high.

### 4. Design elements with no behaviour in the app

**Answer:** Two, both in the strip's right end. Neither is drawn consistently between 01 and 09.

**Evidence**
- "Compare · Postman would keep only the last one" (01, `b7qfZ`) — a `git-compare` icon and a sentence. Nothing in
  the app compares responses (`rg -i compare src/renderer` finds only unrelated matches). It reads as a marketing
  note, not a control.
- Split by auth is drawn in 09 and absent in 01. The app always shows a Split by auth button in the strip
  (`app.tsx:2786`) **and** one in the History title row (`app.tsx:3602`); both set the same preference
  `dp.splitByAuth` (`app.tsx:869`). The design draws it as a switch (`role="switch"` would be the matching ARIA
  role), the app as a pressed button.

**Verified by:** Pencil node dump; `rg`.

**Confidence:** high.

### 5. e2e specs that locate the response panel

**Answer:** About 60 locator lines in 12 specs. Most locate by `data-testid` (`responses-strip`, `response-status`,
`response-body`, `response-headers`, `picked-state`) or by tab name; these survive a restyle that keeps the test ids
and accessible names.

**Evidence**
- `e2e/responses.spec.ts:50` — picks chips with `getByRole('button', { name: /^(?!Delete |Split by auth$)/ })`: a
  switch named "Split by auth" with role `switch` stays out of that match; a new button in the strip (e.g. Compare)
  enters it.
- `e2e/responses.spec.ts:183`, `e2e/history-grouping.spec.ts:37` — find "Split by auth" by role `button`. Changing the
  strip control to `role="switch"` breaks `responses.spec.ts:183`.
- `e2e/environment-history.spec.ts:170` — asserts the strip contains "Y — this call is not in Y". Moving the notice out
  of the strip label breaks it.
- `e2e/delete.spec.ts:92-131` — "Delete response …" buttons inside the strip.
- `e2e/shell.spec.ts:230-239` — response tabs by name `/^Headers/` and `'Body', exact: true`. A count inside the
  Body tab ("Body JSON") breaks the `exact` match unless the count is outside the accessible name.
- `e2e/bodies.spec.ts` and `e2e/body-safety.spec.ts` — Pretty/Raw by role `button` with `aria-pressed`, and
  `data-testid="response-body-view"` with `data-view` (7 matches of `-view`). Moving the switch to the tab row must
  keep both.

**Verified by:** text search only; no spec was run.

**Confidence:** medium — a locator built in a helper may hide further dependencies.

## What the code does not say

- **The Pretty/Raw choice belongs to one body, not to the tab row.** `InlineBodyText` resets it when the bytes change
  and `PagedBodyText` keeps it in a ref because a page formatted in flight reads it (`app.tsx:3195-3196`). The design
  puts the switch on the tab row, shared by the Body tab, while the call record shows two bodies (request and response)
  each with their own switch. Lifting the state out changes who owns it.
- **The strip and the History title row drive one preference.** A switch in the strip that looks local changes the
  History grouping too (`useRequestGroups` reads `splitByAuth`, `app.tsx:910-916`).
- **"Request as sent" in the workspace duplicates a call-record column.** The column's markup (`app.tsx:2427-2452`)
  is inline in `CallPanel`; reusing it means extracting it, which touches slice 5's component.
- **The "×" cannot sit inside the chip as a nested button.** The chip is a `<button>`; HTML does not allow a button
  inside a button. The design's single chip outline has to be drawn around two sibling buttons, which is what
  `.chip-group` already does structurally.
- **Screen 03 states for the response** (in flight, not recorded, database not running) are drawn in screen 03, which
  the roadmap assigns to slice 10, not here.

## Surprises

1. Most of the panel already follows the design: header row, pill, meta, recorded chip, strip, tabs. The gaps are
   icons, the record id, the tab counts, the "Request as sent" tab, the Pretty/Raw position, the switch and auth chip,
   and the notice. The slice is smaller than the roadmap row implies, except for the Pretty/Raw move.
2. Screens 01 and 09 disagree on the strip's right end (Compare text vs Split by auth switch).
3. `CompletionView` is shared with the call record: restyling it here restyles slice 5's response column, which the
   change boundary excludes.

## Prior art found

- `context/archive/responses-strip/record.md` — built the strip and its chips; the source of `ResponsesStrip`.
- `context/archive/history-grouping/record.md` — introduced Split by auth and the shared preference.
- `context/archive/environment-aware-history/record.md` — introduced `resultOutside` and the "not in X" text.
- `context/archive/request-editors/record.md` — slice 3; set the pattern of moving components to `src/renderer/<area>/`
  in one step with no spec edited, then restyling.
- `context/foundation/lessons.md` — "Show each test red with the behaviour it protects removed" and "Update a
  test-strategy row's coverage cell in the change that adds the coverage" apply to any new scenario here.

## Unanswered

- Exact spacing, radii and font sizes: the screenshots were too small to read them. An export of `nGDU3` and `drbb3` at
  2x, or reading each frame's `padding`/`cornerRadius` with the MCP, settles it at build time.
- Whether e2e helpers in `e2e/support.ts` locate any response control indirectly: not searched beyond the specs.
