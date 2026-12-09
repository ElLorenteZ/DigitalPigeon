---
change_id: history-sidebar
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: History sidebar as screens 01 and 09

## Phase 1 — History components in `src/renderer/history/`

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `history/history-list.tsx` (`HistoryList`, `HistoryRow`, `MethodBadge`, `RequestGroupsState`,
`groupKeyText`, `groupText`, `outcome`, day helpers, `pathOf`, `hostOf`), `history/status-filter.tsx`
(`StatusFilter`). `app.tsx` 3,559 → 3,123 lines. No spec in the diff.

```
$ npm run typecheck && npm run lint && npm run test:unit
      Tests  566 passed (566)
$ npm run test:e2e
  179 passed (2.2m)
$ git diff --stat main -- e2e
(no output)
```

PASS.

**Drift:** decision — `plan.md` written after this phase ran (the move was the established first step of every M3
slice).

## Phase 2 — Screen 09's History

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risks:** split group names and expanded calls show credentials; the ⌘K hint promises a shortcut that does nothing.

**Changed:** title row (count, `· <environment>` as `history-environment`, Filters as a sliders icon button named
"Filters"); search field with icon and `⌘K` hint, `aria-keyshortcuts`; ⌘K / Ctrl+K handler in `App`; status filter
with icon and "Status" inside one bordered field; view row (segment with icons, "N requests · M calls", Split by auth
as the strip's switch — CSS shared by selector, `.history-controls .switch-toggle`); group rows (chevron icon first,
"newest <time>", ×count); expanded calls compact (dot, code, time, `authKey`, duration; accessible names unchanged).
Group names under split use `authKey`. `e2e/history-grouping.spec.ts`: tokens lengthened to show a tail, names
ported, new assertions and the ⌘K scenario.

```
$ npx playwright test e2e/history-grouping.spec.ts e2e/status-filter.spec.ts e2e/environment-history.spec.ts \
    e2e/search.spec.ts e2e/delete.spec.ts e2e/shell.spec.ts
  48 passed (46.5s)
$ npx playwright test e2e/history-grouping.spec.ts --repeat-each=3
  27 passed (15.6s)
red 1 — no ⌘K handler:
    Error: expect(locator).toBeFocused() failed
    Received: inactive
    > 308 |   await expect(window.getByLabel('Search history')).toBeFocused();
red 2 — group names as `header: value`:
    Error: expect(locator).toBeVisible() failed  (the group named "· Bearer …aaaa — 2 calls" is not there)
    > 151 |   ).toBeVisible();
red 3 — compact auth as the full value:
    Expected: "Bearer …aaaa"
    Received: "Bearer alpha-token-aaaa"
```

PASS.

**Drift:** decision — the status field, the view row and the compact rows needed layout fixes after the first
screenshot (label outside the border, "By request" wrapping, tall rows).

## Phase 3 — Screen 09 beside the app; gates

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `shot-history.png` (throwaway spec, deleted), `design-09-history.png` (export of `sdlwP`).

```
$ npm run typecheck && npm run lint && npx oxfmt --check src e2e
(0 errors, 0 warnings)
$ npm run test:unit
      Tests  566 passed (566)
$ npm run test:integration
      Tests  449 passed (449)
$ npm run test:e2e
  180 passed (2.2m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

Differences from screen 09: Split by auth on a line of its own (not drawn); the count reads "5 calls", not "6 of 41
calls" (the total under no filter is not fetched).

PASS.

**Drift:** none.

## Code review fixes — pass 1 (2026-12-09)

`/code-review main...history-sidebar`: 6 findings, all **fixed**.

1. (important) ⌘K fired over modal dialogs, inside Monaco, after other handlers, and with Ctrl on a Mac — the handler
   now needs the platform's modifier (`IS_MAC`), and skips `defaultPrevented`, an open `[aria-modal="true"]`, and
   targets inside `.monaco-editor`.
2. (important) Split groups whose auths read the same under `authKey` had the same name — `splitAuthNames` numbers
   the second and later "(2)", "(3)".
3. Compact rows hid host and query — the row's `title` holds the URL.
4. "⌘K" shown on Windows / Linux — "Ctrl K" there; `aria-keyshortcuts` per platform.
5. 36px gutter left on group rows — removed.
6. Comments left behind by the move — moved beside `StatusFilter` / `HistoryList`, or removed.

```
$ npx playwright test e2e/history-grouping.spec.ts --repeat-each=3
  27 passed (16.1s)
red 1 — no modal check (after waiting two frames; the first red run passed because the check read focus before the
shortcut's next-frame focus):
    Error: expect(locator).toBeFocused() failed
    Received: inactive
    > 337 |   await expect(window.getByLabel('New environment name')).toBeFocused();
red 2 — no numbering:
    Expected: 1
    Received: 2
    > 174 |   ).toHaveCount(1);
$ npm run test:unit
      Tests  566 passed (566)
$ npm run test:e2e
  180 passed (2.2m)
```

No review pass has run on these fixes (author's session instruction; recorded in `review.md`).
