---
change_id: environment-pill
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: Environment pill and menu, and the environments dialog

## Phase 1 — `EnvironmentsEditor` in `src/renderer/environment/`

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `src/renderer/environment/environments-dialog.tsx` holds `EnvironmentsEditor`, unchanged; `app.tsx`
3,643 → 3,572 lines. No spec in the diff.

**Verification**

```
$ npm run typecheck && npm run lint && npm run test:unit
      Tests  564 passed (564)
$ npm run test:e2e
  176 passed (2.1m)
$ git diff --stat main -- e2e
(no output)
```

PASS.

**Drift:** none.

## Phase 2 — Pill and menu replace the select and the toggle

- **Executor:** lz-e2e
- **Status:** done (verified together with Phase 3, below)
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risk:** the custom listbox loses what the native select gave: choosing by keyboard, closing without a change, and
storing the choice.

**Changed:** `environment/environment-menu.tsx` (`EnvironmentMenu`, `environmentLabel`): the pill
(`aria-haspopup="listbox"`, named "Environment: <name>", `data-environment-id` / `data-environment-label`) and a
listbox "Environments" (arrows, Home / End, Enter / Space, Escape, Tab, click outside), "Manage environments…", the
hint. `environment/environment-colour.ts` (D1) with unit tests. `app.tsx` uses it in place of the select and toggle.
`index.css` — pill, popup, options, dots. Specs: `support.ts` (`environmentPill`, `chooseEnvironment`,
`environmentId`, `environmentIdOf`, `expectEnvironmentChoices`, `openEnvironments` via the menu,
`closeEnvironments`; `showRequest` closes the dialog first); `environment-history`, `environments`, `request-header`,
`saved-requests`, `shell`, `templates` ported ("All" → "All environments", D2).

**Verification** — scenario "the environment menu is driven by keyboard, and the pill shows the chosen name and base
address" (`environments.spec.ts`):

```
$ npx playwright test e2e/environments.spec.ts --repeat-each=3
  27 passed (18.5s)
red — the menu closes without passing the choice on:
    Expected substring: "kbd-1796849852453"
    Received string:    "All environments"
    > 447 |   await expect(pill).toContainText(kbd);
```

The scenario first failed under `--repeat-each` on the stored choice: the earlier scenario "a held choice …" left a
`setActiveEnvironment` stub that answers without storing, so every later choice in the file went unstored. That
scenario now settles and restores its stub. Unique environment names per run keep the option lookup unambiguous.

**Drift:** decision — Phases 2 and 3 verified together: closing the editor (a ported `shell.spec.ts` step) needs the
dialog's Close, so the Phase 2 spec run waited for Phase 3. Decision — a pre-existing stub leak in
`environments.spec.ts` fixed (not in the plan).

## Phase 3 — Dialog replaces the panel

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Risk:** the modal dialog covers the workspace, so flows that edit environments and then send are blocked; Save
appears for rows with nothing to save.

**Changed:** `environment/environments-dialog.tsx` (`EnvironmentsDialog`, was `EnvironmentsEditor`): screen 08 —
title with × ("Close environments"), lead text, table (marker dot, name, base, Save only for an edited row,
"selected", Delete icon), new row with "Add" (accessible name "Add environment" kept), two notes, footer with
"Unsaved: …" (`data-testid="environments-unsaved"`) and Close; Escape closes. `index.css` — dialog styles; the old
panel styles removed. Specs: `rowOf` / `environmentRow` open the dialog and wait for the row; `environments.spec.ts`
closes the dialog before sending.

**Verification** — scenario "the environments dialog offers Save only for an edited row, names the unsaved edit, and
closes with Escape":

```
red — Save always shown:
    Expected: 0
    Received: 1
    > 469 |   await expect(button(`Save environment ${n}`)).toHaveCount(0);
$ npm run test:e2e   (before the two new scenarios)
  176 passed (2.2m)
```

PASS.

**Drift:** none beyond Phase 2's.

## Phase 4 — Screens 08 and 09 beside the app; gates

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `shot-menu.png`, `shot-dialog.png` (throwaway spec, deleted), `design-09-environment-menu.png`,
`design-08-environments-dialog.png` (Pencil exports of `zSHA3`, `VeuyW`). No `test-strategy.md` row names the
environment select or editor; no cell changed.

**Verification**

```
$ npm run typecheck && npm run lint && npx oxfmt --check src e2e
(0 errors, 0 warnings; All matched files use the correct format.)
$ npm run test:unit
      Tests  566 passed (566)
$ npm run test:integration
      Tests  449 passed (449)
$ npm run test:e2e
  178 passed (2.2m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

Against the design: pill, menu (All environments with its sub-line, divider, dot · name · base, check on the
selected, Manage environments…, hint) and dialog follow screens 09 and 08. Differences: dot colours come from the
name (D1), not the design's fixed choice; the dialog's "selected" tag yields to Save when the selected row is edited.

PASS.

**Drift:** none.

## Code review fixes — pass 1 (2026-12-09)

`/code-review main...environment-pill`: 7 findings.

1. (important) A refused save / add / delete shows its reason behind the dialog's backdrop — **fixed**: the dialog
   takes `error` and shows it (`data-testid="environments-error"`, `role="alert"`); the page-level alert shows only
   while the dialog is closed.
2. (important) No keyboard route to "Manage environments…" — **fixed**: Tab from the list focuses it; Shift+Tab
   returns; Escape closes.
3. Enter past the end of a list that shrank chooses All — **fixed**: an index past the end chooses nothing.
4. Escape or Close drops unsaved edits — **accept**: the footer names them; screen 08 draws no confirmation.
5. No focus trap; focus not returned — **fixed**: Tab cycles inside the dialog; closing focuses the pill
   (`pillRef`).
6. Escape fails after a backdrop click — **fixed**: Escape is heard on `document` while the dialog is open.
7. Picking the current choice stores it again and clears the detected notice — **fixed**: no `onChoose` for the
   current choice (the select's `onChange` behaviour).

```
$ npx playwright test e2e/environments.spec.ts --repeat-each=3
  27 passed (18.7s)
red 1 — error not drawn in the dialog:
    Expected substring: "cannot have a query"
    > 200 |   ).toContainText('cannot have a query');
red 2 — Tab closes the list:
    Error: expect(locator).toBeFocused() failed
    > 469 |   ).toBeFocused();
red 3 — Escape heard only on the dialog:
    Expected: 0
    Received: 1
    > 499 |   ).toHaveCount(0);
$ npm run test:unit
      Tests  566 passed (566)
$ npm run test:e2e
  178 passed (2.2m)
```

Items 3 and 7 have no scenario: 3 needs the list to shrink while open (a refresh landing mid-choice), 7 is a
one-line guard checked by reading.

## Code review fixes — pass 2 (2026-12-09)

`/code-review main...environment-pill` after pass 1's fixes: 6 findings.

1. (important) Shift+Tab from the freshly opened dialog leaves it — **fixed**: focus on the dialog element counts as
   before the first control.
2. (important) The dialog shows choice and list errors as a refused save, and a choice clears a save error — **fixed**:
   `environmentsChangeError` holds only the dialog's save / add / delete outcome, cleared on close; the title-bar
   alert keeps choice and list errors.
3. Tab out of the menu leaves focus on the page body — **fixed**: Tab from Manage and Shift+Tab from the list
   focus the pill, then close.
4. Escape drops unsaved edits — **accept** (as pass 1, item 4).
5. `aria-activedescendant` past the end of a shrunk list — **fixed**: `activeIndex` clamps it.
6. Pill names only the environment, and names may repeat — **fixed**: "Environment: <name> — <base>".

New scenario "the dialog shows only its own errors, and keeps keyboard focus inside" (`environments.spec.ts`).

```
$ npx playwright test e2e/environments.spec.ts --repeat-each=3
  30 passed (20.3s)
red 1 — dialog given the shared error:
    Expected: 0
    Received: 1
    > 531 |   await expect(dialog.getByTestId('environments-error')).toHaveCount(0);
red 2 — trap ignores focus on the dialog element:
    Expected: 1
    Received: 0
    > 533 |   await expect(dialog.locator(':focus')).toHaveCount(1);
$ npm run test:unit
      Tests  566 passed (566)
$ npm run test:e2e
  1 failed, 178 passed (2.3m) — panel-actions.spec.ts:79 "Replay brings Cancel into view…" (5.0s timeout)
$ npx playwright test e2e/panel-actions.spec.ts --repeat-each=3
  9 passed (14.4s)
$ npx playwright test   (full, again)
  179 passed (2.2m)
```

The one failure did not repeat; it passed in every earlier full run of this change. No review pass has run on pass
2's fixes (author's session instruction; recorded in `review.md`).
