---
change_id: search-results
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: Search results and facets as screen 04

## Phase 1 — Search components in `src/renderer/search/`

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `search/search-view.tsx` (`Filters`, `NO_FILTERS`, `hasFilters`, `queryOf`, `SearchFilters`,
`SearchResults`, helpers). `app.tsx` 2,937 → 2,473 lines. No spec in the diff.

```
$ npm run typecheck && npm run lint && npm run test:unit
      Tests  566 passed (566)
$ npm run test:e2e
  181 passed (2.2m)
```

PASS. **Drift:** decision — `plan.md` written after this phase.

## Phase 2 — Screen 04's gaps

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risk:** search shows the head of a credential (facet, chip, table, summary, tooltip).

**Changed:** `maskedAuth` (via `authKey`) in facet options (numbered when two mask alike), chips, summary and the
table; the facet's raw-value `title` removed; `sentText` ("Today 14:32:07"); title row "Search history · N calls"
(`search-count`, from the method facet's counts); footnote icon; row actions hidden until hover / focus / selection
(buttons hidden, not the cell, which kept the row's width); checkbox accent colour. `dayLabel` / `startOfDay`
exported from `history/history-list.tsx`. `e2e/search.spec.ts` Cookie scenario ported to `Cookie …c123`, asserts
no `session=abc123` in the results or filters, and the Sent day.

```
$ npx playwright test e2e/search.spec.ts --repeat-each=3
  30 passed (52.5s)
red 1 — table cell as `header: value` (applied: received text holds the value):
    Expected substring: "Cookie …c123"
    Received string:    "GET127.0.0.1:59461/me—Cookie: session=abc1232001 msToday 10:59:05 PMResendEdit×"
red 2 — facet as `detail: value`:
    Error: expect(locator).toBeVisible() failed  (no option "Cookie …c123")
    > 215 |   await expect(option).toBeVisible();
red 3 — Sent as `toLocaleString()` (count 1):
    Expected pattern: /^Today /
    Received string:  "12/9/2026, 10:59:22 PM"
```

The counts before reds 1 and 2 printed 0 because the grep pattern held `$`; the received text in red 1 and the
missing option in red 2 show the mutations applied.

PASS. **Drift:** none.

## Phase 3 — Screen 04 beside the app; gates

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `shot-before.png`, `shot-search.png` (throwaway spec, deleted), `design-04-results.png`,
`design-04-facets.png`.

```
$ npm run typecheck && npm run lint && npx oxfmt --check src e2e
(0 errors, 0 warnings)
$ npm run test:unit            Tests  566 passed (566)
$ npm run test:integration     Tests  449 passed (449)
$ npm run test:e2e             181 passed (2.2m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

Differences from screen 04: no auth sub-label (D1); the facet chips sit under the title row as before.

PASS. **Drift:** none.

## Code review fixes — pass 1 (2026-12-09)

`/code-review main...search-results`: 7 findings.

1–2. (important) The sidebar's "N calls" summed the method facet, which the server counts with the method filter
   left off, and ignored calls held for undo — **fixed**: the count is removed; the results header holds the one
   matching count.
3. (important) Numbered auth names in the facet but not in chips, summary or table — **fixed**: `authNamesOf` builds
   the names once from the facet; chips, summary and table use it.
4. Cookie label falls back to Authorization while facets load — **accept**: transient, resolved when results land.
5. "Today" goes stale past midnight — **accept**: the table re-renders on any search or refresh.
6. Hidden row buttons stay clickable — **accept**: `pointer-events: none` stopped clicks on the buttons in the specs
   that click them (4 failures), and the buttons show on hover and focus; tried and reverted.
7. (pre-existing) Auth facet keyed by value only — **accept**: `src/core`, outside this change.

New scenario "two auth values that mask alike are told apart in the facet, the chips and the summary".

```
$ npx playwright test e2e/search.spec.ts -g "mask alike" --repeat-each=3
  3 passed (6.2s)
red — chips via `maskedAuth` (count 1):
    Expected: 1
    Received: 2
    > 417 |   ).toHaveCount(1);
$ npm run test:unit      Tests  566 passed (566)
$ npm run test:e2e       182 passed (2.2m)
```

No review pass has run on these fixes (author's session instruction).
