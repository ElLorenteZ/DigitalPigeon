---
change_id: request-editors
title: Restyle the query, headers, form and multipart editors, and move the request form out of app.tsx
status: closed
ticket: null
created: 2026-12-06
updated: 2026-12-08
closed: 2026-12-08
produced-by: lz-change
---

## Intent

Opened with `/lz-change request-editors` and no further text, right after `request-header-bar` (M3 slice 2) was
archived. The intent is M3 slice 3 of `context/foundation/roadmap.md`:

> Query, headers, form and multipart editors — Name/value tables and the parts editor look like screen 07; a refused
> header is marked in its own row. Also moves `RequestForm`, `BodyEditor`, `RowsEditor` and `PartsEditor` out of
> `app.tsx` together (left there by `body-code-editor`, review F4: moving them apart makes two files import each
> other)

## Boundary

**This change covers:**
- The Query and Headers name/value tables as screen 07 draws them: rows with a remove ×, an "Add …" link.
- A refused header marked in its own row (screen 07).
- The Form body's name/value table and the Multipart parts editor: Text/File switch per part, file chip (screen 07).
- The states screen 11 draws for these editors, if any.
- `RequestForm`, `BodyEditor`, `RowsEditor` and `PartsEditor` moved out of `src/renderer/app.tsx` together, into
  files under `src/renderer/request/` (M3 exit criterion 6; `body-code-editor` review F4).
- e2e specs that locate these editors' controls, ported inside this change.

**Explicitly not in this change:**
- The save bar, request bar, Edit banner and notices — done in M3 slice 2 (`request-header-bar`).
- The JSON / XML / Text body editor and the body type picker — done in M3 slice 1 (`body-code-editor`); only moved
  with `BodyEditor`, not restyled.
- The response panel (slice 4), call record (slice 5), environment pill and dialog (slice 6), sidebars (slice 7).
- Any change in `src/core/` or `src/server/`: what is sent, saved and recorded does not change, including which
  headers are refused. A need there re-cuts the slice.
- New behaviour the design draws that the app does not have: listed as a decision for the author, not built until
  decided (M3 rule).

## Notes

- Prior art: `context/archive/request-header-bar/record.md` (state set and cleared at the `formIdentity` replacement
  points; `getByLabel` matches label substrings), `context/archive/body-code-editor/record.md` (why `RequestForm` and
  the editors move together), `context/archive/workspace-shell/` (porting e2e locators).
- Design file: `~/Documents/digital-pigeon.pen`, screen 07 and the relevant cards of screen 11. Read through the
  Pencil MCP only.
- Calibration from the roadmap: about one day and one code-review pass per slice; keep accessible names stable where
  the design allows.
- Outcome (closed 2026-12-08): built in 6 phases, each verified in `progress.md`; review verdict merge-with-fixes, F1
  and F2 fixed, F3 and F4 accepted, /code-review passes 1–3 triaged (F5). Opened as draft PR #21; not merged at close.
  Open: the author's judgement of the screen 07 screenshots (M3 exit criterion 1).
