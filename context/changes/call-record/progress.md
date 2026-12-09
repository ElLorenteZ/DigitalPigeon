---
change_id: call-record
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: Restyle the call record as screen 02

## Phase 1 — `CallPanel` and its helpers live in `src/renderer/call/`

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `src/renderer/call/call-panel.tsx` (`CallPanel`, `stateText`, `Opened`), `src/renderer/call/curl-view.tsx`
(`CurlView`, `CurlOutcome`; the workspace's curl export imports it too). `app.tsx` 3,874 → 3,643 lines; imports the
move left unused removed. No spec in the diff.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit
      Tests  563 passed (563)
$ npm run test:e2e
  172 passed (2.0m)
$ rg -l "from '\.\./app'" src/renderer/call
(no output; exit 1)
$ git diff --stat main -- e2e
(no output)
```

PASS.

**Drift:** none.

## Phase 2 — Header as screen 02

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risks:** a user who opens a call cannot get back to what they typed (the back button is removed); a failed open
strands the user in the call view; the auth chip shows the head of a credential.

**Changed**
- `app.tsx` `.call-view`: the `.back` button is replaced by the crumb row (`nav` "Breadcrumb": a "History" or "Search
  results" button, chevron, `Call #<shortId>`), drawn with or without a call (plan D1, revision 1).
- `call/call-panel.tsx`: request line without the sent time; chips with icons in screen 02's order (status, state,
  duration via `msText`, `Sent <date>`, `Immutable record`, `env: <name>` with the base address as `title`, saved
  request, auth via `authKey`, `data-testid="call-auth"`); actions "Delete", "Copy as curl", "Edit & resend",
  "Resend exactly" with icons (D2).
- `response/call-text.ts`: `shortId` 8 + 4 (D3), unit test; `request/form-origin.tsx` imports it.
- `index.css`: crumb, chips and action buttons.
- Specs ported: `support.ts` (`breadcrumb`, `showRequest` via the crumb), action names in 9 specs, `call-environment`
  text and `title` (6 assertions), breadcrumb locators (`responses`, `request-header`, `panel-actions`, `replay`),
  `search.spec.ts` way back. `shell.spec.ts` way-back scenario rewritten; new auth chip scenario;
  `open-call-failures.spec.ts` asserts the crumb after a failed open.

**Verification**

```
$ npx playwright test e2e/shell.spec.ts e2e/panel-actions.spec.ts e2e/replay.spec.ts e2e/request-header.spec.ts \
    e2e/responses.spec.ts e2e/open-call-failures.spec.ts e2e/search.spec.ts e2e/environments.spec.ts \
    e2e/saved-requests.spec.ts
  88 passed (56.0s)
$ npx playwright test e2e/open-call-failures.spec.ts e2e/shell.spec.ts --repeat-each=3
  42 passed (13.2s)
```

Red runs:

```
A — crumb onClick does nothing:
    Error: expect(locator).toBeHidden() failed
    > 120 |   await expect(window.getByTestId('call-panel')).toBeHidden();
B — crumb row drawn only with a call:
    Error: expect(locator).toBeVisible() failed
    > 121 |       await expect(back).toBeVisible();
C — auth chip as `header: value.slice(0, 12)…value.slice(-4)`:
    Expected: "Authorization: Bearer …a91f"
    Received: "Authorization: Bearer eyJhb…a91f"
```

The first full e2e run had 12 failures, all locators: the `Call` heading and breadcrumb now sit outside `call-panel`,
the id lost its `#` prefix to a space inside `<code>`, and the new auth scenario left the request on its Headers tab.
Fixed in code (`#` inside `<code>`) and specs. The full suite runs again in Phase 5.

PASS.

**Drift:** decision — the environment chip reads `env: <name>` as screen 02 draws and keeps the base address as its
`title` (not in the plan), so the recorded address stays checkable.

## Phase 3 — Other responses label and hint

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `call/call-panel.tsx` — the other responses label names a split's auth through `authKey` (was
`authLabel`, which showed `Authorization: Bearer A`); the hint carries the `info` icon. `index.css` — hint layout.
`e2e/responses.spec.ts` Split by auth scenario asserts `Other responses to GET /split-by-auth · Bearer …` and no
`Bearer A`.

**Verification**

```
$ npx playwright test e2e/responses.spec.ts -g "Split by auth"
  1 passed (2.2s)
red — label as `header: value`:
    Expected substring: "Other responses to GET /split-by-auth · Bearer …"
    Received string:    "Other responses to GET /split-by-auth · Authorization: Bearer A2011:35:30 PM1 ms"
$ npx playwright test e2e/responses.spec.ts e2e/environment-history.spec.ts --repeat-each=3
  48 passed (24.7s)
```

PASS.

**Drift:** none.

## Phase 4 — Response column stacked

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risk:** in the record, the response body or headers sit behind a tab, so a tab left open on one call hides the
next call's body.

**Changed:** `response/completion-view.tsx` — `layout: 'tabs' | 'stacked'`; `'stacked'` draws "Headers · n", the
header table, then a "Body" label row with Pretty / Raw in a `.body-controls` slot (the same `controls` portal as the
workspace tab row), then the body. `call/call-panel.tsx` passes `layout="stacked"`. `index.css` — `.label-row`,
`.body-controls`. `e2e/shell.spec.ts` — the tab-carryover scenario is replaced by "each call opened shows its response
headers and body together, with Pretty / Raw beside the body".

**Verification**

```
$ npx playwright test e2e/shell.spec.ts -g "headers and body together" --repeat-each=3
  3 passed (4.8s)
red — record passes layout="tabs":
    Error: expect(locator).toHaveCount(expected) failed
    Expected: 0
    Received: 1
    > 272 |     await expect(panel.getByRole('tablist', { name: 'Response' })).toHaveCount(
```

The first green runs failed on the expected body text: the JSON body is pretty-printed over three lines. The scenario
now expects the formatted text.

PASS.

**Drift:** none.

## Phase 5 — Screen 02 beside the app; all gates

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `shot-call-record.png` (throwaway spec on the test database, 1440 × 900, deleted after) and
`design-02-call-record.png` (Pencil export of `aJeTB > WAjul`) in this folder. `test-strategy.md` T2.10 cell and a
revision line.

**Verification**

```
$ npm run typecheck && npm run lint && npx oxfmt --check src e2e
(0 errors, 0 warnings; All matched files use the correct format.)
$ npm run test:unit
      Tests  564 passed (564)
$ npm run test:integration
      Tests  449 passed (449)
$ npm run test:e2e
  173 passed (2.1m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

Screenshot against the design: breadcrumb, request line, chip row, actions, other responses, hint and the two panels
follow screen 02. Differences: the design's panels share one height; the app's request panel ends at its content.
Alignment judgement is the author's (M3 exit criterion 1).

PASS.

**Drift:** none.

## Code review fixes — pass 1 (2026-12-09)

`/code-review main...call-record`: 5 findings. Dispositions (agent, under the author's session instruction):

1. Crumb reads "History" when it returns to the request form — **accept**: screen 02 draws "History"; the History list
   stays in the sidebar beside the call.
2. The crumb shows the previous call's id while the next loads, and none after a failed open — **fixed**:
   `openingId` holds the call last asked for (`openCall`), and the crumb names it. New scenario in
   `open-call-failures.spec.ts` ("while a call loads, the breadcrumb names the call asked for"); the failed-open
   scenario asserts the crumb holds an id that is not the previous call's.
3. The base address is only a tooltip — **fixed**: also sr-only text in the chip (`env: alpha — <base>` for a screen
   reader); 6 assertions ported.
4. No response size in the record — **accept**: screen 02 draws none; the stacked layout ignores `heading`.
5. Short custom auth header shows "…" — **dispute**: `authOf` (`src/core/headers.ts:11-22`) returns only
   Authorization or Cookie.

```
$ npx playwright test e2e/open-call-failures.spec.ts e2e/environments.spec.ts e2e/saved-requests.spec.ts --repeat-each=3
  96 passed (52.2s)
red — crumb id from `opened`:
    Expected: not "#http://s…est/"
    Received: "#http://s…est/"
    > 162 |   await expect(id).not.toHaveText(shownId);
red — sr-only base address emptied:
    Expected: "env: alpha — http://127.0.0.1:56453/api"
    Received: "env: alpha"

## Code review fixes — pass 2 (2026-12-09)

`/code-review main...call-record` after pass 1's fixes: 5 findings.

1. While the next call loads, the panel and its Delete / Resend still act on the previous call under the next call's
   name — **fixed**: `openPending` from `openCall` until the latest open answers; meanwhile "Loading the call…"
   (`data-testid="open-status"`) and no `CallPanel`. Scenario extended in `open-call-failures.spec.ts`.
2. Crumb label "History" — **accept** (as pass 1, item 1).
3. The failed-open crumb assertion could not fail — **fixed**: it captures the id shown before and asserts the crumb's
   id differs.
4. `layout="stacked"` ignores other props silently — **accept**: one caller; the prop's comment names the props that
   do not apply.
5. In-flight state icon unstyled — **fixed**: colour and spin, none under `prefers-reduced-motion`.

```
$ npx playwright test e2e/open-call-failures.spec.ts --repeat-each=3
  15 passed (7.2s)
red — CallPanel rendered without the openPending check:
    Expected: 0
    Received: 1
    > 169 |   await expect(testApp.window.getByTestId('call-panel')).toHaveCount(0);
red — crumb id set only after a successful open:
    Expected: not "#1d8aabbe…fee0"
    Received: "#1d8aabbe…fee0"

**Full e2e after pass 2's fixes:** three full runs on a loaded machine (Spotlight indexing and a VPN helper at about
300% CPU, load average 10–23) took 26, 51 and 7.1 minutes. Each failed a different set of tests: 3, then 4, then 1.
The last failure was `shell.spec.ts:201`, where the send was refused with "Database not running". Every failing file
passes when run alone:

```
$ npx playwright test e2e/request-header.spec.ts      23 passed (9.2s)
$ npx playwright test e2e/bodies.spec.ts              10 passed (13.0s)
$ npx playwright test e2e/status-filter.spec.ts e2e/panel-actions.spec.ts   11 passed (9.7s)
$ npx playwright test e2e/shell.spec.ts               10 passed (3.9s)
$ npx playwright test   (third run)                   173 passed, 1 failed (7.1m)
```

The failures are attributed to the machine's load, not to this change: `openPending` is set and cleared only in
`openCall`, and `latestOpen` has no other writer (`rg latestOpen src/renderer/app.tsx`).

## Code review fixes — pass 3 (2026-12-09)

`/code-review main...call-record` after pass 2's fixes: 4 findings.

1. Deleting the call shown before, while the next loads, leaves the call view — **fixed**: `openCall` clears
   `opened` when it starts.
2. (pre-existing) A call deleted while it loads opens when its answer arrives — **fixed**: `deleteLater` also matches
   `openingId`, and drops the load (`latestOpen` bumped, `openPending` cleared).
3. Crumb label "History" — **accept** (as passes 1 and 2).
4. In-flight record says "No response was recorded" — **fixed**: "Waiting for the response…".

`open-call-failures.spec.ts`: two scenarios ("a call deleted while it loads does not open…", "deleting the call shown
before, while the next one loads, keeps the call view on the next one"); the get-call stub now returns the id asked
for, so the app's id comparisons hold in the stubbed scenarios (with the stub's own id, red run 2 passed).

```
$ npx playwright test e2e/open-call-failures.spec.ts --repeat-each=3
  21 passed (8.1s)
red 1 — deleteLater matches `opened` only:
    Expected: 0
    Received: 1
    > 203 |   await expect(testApp.window.getByTestId('call-panel')).toHaveCount(0);
red 2 — `opened` kept while the next call loads:
    Error: expect(locator).toBeVisible() failed
    > 219 |   await expect(testApp.window.getByTestId('open-status')).toBeVisible();
$ npm run test:unit
      Tests  564 passed (564)
$ npm run test:e2e
  176 passed (2.0m)
```

No review pass has run on pass 3's fixes (author's session instruction: no stops; recorded in `review.md`).
