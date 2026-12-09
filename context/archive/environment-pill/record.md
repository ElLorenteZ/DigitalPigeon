---
change_id: environment-pill
title: Environment pill and menu in the title bar, and the environments dialog (screens 01, 08, 09, 11)
produced-by: lz-archive
archived: 2026-12-09
change-opened: 2026-12-09
ticket: null
verdict: merge (lz-review); two /code-review passes, pass 2's fixes unreviewed
outcome: shipped
milestone: M3, slice 6 (roadmap.md)
branch: environment-pill
raw: raw/
---

## 1. What was built

`EnvironmentsEditor` moved out of `app.tsx` first (3,643 → 3,559 lines after the slice). The native environment
select and the "Environments" toggle became a title-bar pill (dot, name, base address, chevrons) that opens a
listbox: "All environments" with its sub-line, each environment with its base address and a check on the selected
one, "Manage environments…" and the hint (screen 09). The inline editor became screen 08's modal dialog: rows with
a marker dot, name, base address, Save only for an edited row, "selected", a Delete icon; a new row with Add; two
notes; a footer naming unsaved edits, and Close.

The detected-environment notice was already as screen 11 (slice 2) and was left as it was.

**Differs from the plan:**
- Phases 2 and 3 were verified together: closing the editor in a ported spec needed the dialog's Close.
- Code review added: the dialog's own error state (`environmentsChangeError`), a focus trap and focus back to the
  pill, Tab from the list to "Manage environments…", Escape on `document`, no re-store of the current choice, and
  the pill named with the base address.
- A pre-existing stub leak in `environments.spec.ts` was fixed when a new scenario exposed it.

## 2. Why this approach

A listbox matches the control's job, choosing one value, and keeps the old option labels as accessible names, so the
specs moved to helpers (`chooseEnvironment`, `environmentPill`, `expectEnvironmentChoices`) without renaming
choices. The dialog is modal as drawn; `showRequest` and `chooseEnvironment` close it first, so specs that edit
environments and then send keep working.

## 3. What was rejected

- **A native `<select>` styled as a pill.** Cannot show two-line options, the check, Manage or the hint.
- **The editor as a restyled inline panel.** Screen 08 draws a modal; the panel pushed the workspace down.
- **`role="menu"` with `menuitemradio`.** The control holds one selected value; a listbox states that.
- **Stored environment colours.** None are stored; colours are a hash of the name (D1), so a name keeps its colour.
- **Confirmation before discarding unsaved edits.** Raised twice by review; not drawn, and the footer names them.

## 4. Surprises

- **A stub leaked across scenarios.** A held-choice scenario left `setActiveEnvironment` answering "ok" without
  storing, so every later choice in the file went unstored. Nothing read the stored choice until this slice.
- **Overlay-covered elements still pass `toBeVisible`.** Review found the save error hidden behind the backdrop while
  the spec's text assertion passed; the spec now scopes it to the dialog.
- **Base addresses are stored with a trailing slash**, so option labels end in `/`.

## 5. What still stands

- `e2e/support.ts` environment helpers are the one way specs choose or read an environment.
- Two error states: `environmentsError` (choice and list, title-bar alert, hidden while the dialog is open) and
  `environmentsChangeError` (dialog only, cleared on close).
- Pass 2's fixes have had no review pass.
- Screens 08 and 09 alignment awaits the author's judgement: `raw/shot-*.png` beside `raw/design-*.png`.
