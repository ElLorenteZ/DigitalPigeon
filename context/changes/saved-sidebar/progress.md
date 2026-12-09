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
