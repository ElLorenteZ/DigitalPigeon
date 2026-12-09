---
change_id: saved-sidebar
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: Saved sidebar as screens 06 and 11

## Phase 1 — `SavedRequestList` moved and restyled

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risks:** the filter hides rows that match, or shows rows that do not; a folded section still lists its rows; the
confirmation loses what it says about the calls; a new user sees an empty panel with no guidance.

**Changed:** `src/renderer/saved/saved-list.tsx` — title "Saved" with "N in M folders" (`saved-count`), filter field
(name or address), New folder field with icon and "+ Folder" (accessible name "Add folder"), folder sections (fold
button named "<folder>, N saved" with `aria-expanded`, icon, count; hover Rename / Delete folder icon buttons with
their old names), rows (method badge, name, path; open button named "<name> — <method> <URL>"; hover Delete), the
confirmation's second line, the empty state. `app.tsx` 3,140 → 2,937 lines. `index.css` — Saved styles (old ones
replaced). Specs: `saved-requests.spec.ts` (18 row filters by the open button's name, 2 list assertions by accessible
name), `multipart.spec.ts` (1). New `e2e/saved-sidebar.spec.ts`.

**Verification**

```
$ npx playwright test e2e/saved-requests.spec.ts e2e/request-header.spec.ts e2e/body-editor.spec.ts \
    e2e/multipart.spec.ts e2e/search.spec.ts
  75 passed, then 20 passed (saved-requests.spec.ts after the last two ports)
$ npx playwright test e2e/saved-sidebar.spec.ts --repeat-each=3
  3 passed (4.4s)
red 1 — filter ignored:     Expected: 0  Received: 1   > 68 |   await expect(rowNamed('Health')).toHaveCount(0);
red 2 — never folded:       Expected: "false"  Received: "true"   > 78 | … toHaveAttribute('aria-expanded', 'false');
red 3 — no calls line:      Expected substring: "Their calls stay in History. This cannot be undone."
red 4 — no empty state:     Expected substring: "Nothing saved yet"   > 52 | …
```

PASS.

**Drift:** decision — moved and restyled in one phase (not the move-first pattern): the component's logic was kept
line for line and only its markup changed, so the move alone would have shown nothing. `plan.md` written during the
build.

## Phase 2 — Screen 06 beside the app; gates

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `shot-saved.png` (throwaway spec, deleted), `design-06-saved.png` (export of `UyOVx`).

```
$ npm run typecheck && npm run lint && npx oxfmt --check src e2e
(0 errors, 0 warnings)
$ npm run test:unit
      Tests  566 passed (566)
$ npm run test:integration
      Tests  449 passed (449)
$ npm run test:e2e
  181 passed (2.2m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

PASS.

**Drift:** none.

## Code review fixes — pass 1 (2026-12-09)

`/code-review main...saved-sidebar`: 8 findings.

1. (important) With a filter typed, the delete confirmation counted the visible rows, not what the delete removes —
   **fixed**: each section carries `total` (unfiltered); the confirmation uses it.
2. (important) The head's count and name under-reported while filtered — **fixed**: both use `total`.
3. No message when nothing matches — **fixed**: `saved-no-match`.
4. The filter matched the hidden host and query — **fixed**: name and path only.
5. A folded section stays folded after a save into it — **accept**: the head's count changes; folding is a view
   choice the user made.
6. Unanchored spec locators — **accept**: the names in those scenarios do not contain each other.
7. Unescaped regex in `saved-sidebar.spec.ts` — **fixed**.
8. (pre-existing) Row delete on one click — **accept**: unchanged behaviour; the row delete moved to a hover icon.

```
$ npx playwright test e2e/saved-sidebar.spec.ts e2e/saved-requests.spec.ts --repeat-each=2
  42 passed (28.5s)
red 1 — counts from the filtered rows (redone: the first attempt did not apply to the formatted lines):
    Error: expect(locator).toBeVisible() failed  (no head named "Orders, 2 saved")
    > 80 |   ).toBeVisible();
red 2 — match the whole URL:
    Error: expect(locator).toBeVisible() failed  (no "saved-no-match" for "127.0.0.1")
    > 75 |   await expect(window.getByTestId('saved-no-match')).toBeVisible();
$ npm run test:unit
      Tests  566 passed (566)
$ npm run test:e2e
  181 passed (2.2m)
```

No review pass has run on these fixes (author's session instruction).
