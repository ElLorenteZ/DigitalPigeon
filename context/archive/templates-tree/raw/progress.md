---
change_id: templates-tree
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: Templates tree and import dialog as screen 05

## Phase 1 — Templates components in `src/renderer/templates/`

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `templates/templates-view.tsx` (`TemplatesTree`, `ImportDialog`, `wsdlGroups`); `app.tsx` 2,473 → 2,069
lines. No spec in the diff.

```
$ npm run typecheck && npm run lint && npm run test:unit
      Tests  566 passed (566)
$ npm run test:e2e
  182 passed (2.2m)
```

PASS. **Drift:** decision — `plan.md` written after this phase.

## Phase 2 — Filter, chevrons, icons

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risk:** the filter hides templates that match, or keeps ones that do not, with no word when nothing matches.

**Changed:** filter field ("Filter templates", path or name), `templates-no-match`; chevron, source icon (braces /
file-code by `kind`), folder icon and counts in the `<summary>` rows (native marker hidden); Import button with icon;
dialog footer's refresh icon. `index.css` — tree styles. New scenario in `e2e/templates.spec.ts` ("the filter narrows
the tree by path or name, and says when nothing matches"); it relies on the templates the file's first scenario
generates, as the file's other scenarios do.

```
$ npx playwright test e2e/templates.spec.ts --repeat-each=3
  18 passed (8.0s)
red — filter ignored (count 1), whole file:
    Expected: 0
    Received: 1
    > 107 |   ).toHaveCount(0);
```

A first red run with `-g` alone failed earlier, at the scenario's first assertion, because without the file's first
scenario no templates existed; it was redone over the whole file.

PASS. **Drift:** none.

## Phase 3 — Screen 05 beside the app; gates

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `shot-templates.png` (throwaway spec, deleted), `design-05-templates.png` (export of `Q6Pbip`).

```
$ npm run typecheck && npm run lint && npx oxfmt --check src e2e
(0 errors, 0 warnings)
$ npm run test:unit            Tests  566 passed (566)
$ npm run test:integration     Tests  449 passed (449)
$ npm run test:e2e             183 passed (2.3m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

Differences from screen 05: no "Folder" button (D1); the ⌘K hint is not drawn in this filter (⌘K is History's).

PASS. **Drift:** none.

## Code review fixes — pass 1 (2026-12-09)

`/code-review main...templates-tree`: 6 findings, all **fixed**.

1. (important) A folded section hid its matches while filtering — sections are keyed by whether a filter is set, so
   they remount open when one is.
2. (important) An old filter hid newly imported templates — a finished import (`outcome`) clears the filter.
3. The filter missed directory and source names — it matches path, name, directory and source.
4. Directory count showed the total under a filter — source and directory counts follow the rows shown.
5. Duplicate CSS rules — merged into the existing `.tree summary`, `.tree summary .count`, `.template-row .path`.
6. (pre-existing) Empty-state text named only OpenAPI JSON — now "OpenAPI JSON or WSDL".

```
$ npx playwright test e2e/templates.spec.ts --repeat-each=3
  18 passed (8.8s)
red — sections not remounted (count 1), whole file:
    Expected: not 0
    Received: 0
    > 109 |   ).not.toHaveCount(0);
$ npm run test:unit      Tests  566 passed (566)
$ npm run test:e2e       183 passed (2.3m)
```

Item 2 has no scenario (it needs a second import under a filter); checked by reading. No review pass has run on these
fixes (author's session instruction).
