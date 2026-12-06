---
change_id: request-header-bar
title: Restyle the request header — save bar, request bar with coloured URL, and the Edit banner
status: closed
ticket: null
created: 2026-12-05
updated: 2026-12-06
closed: 2026-12-06
produced-by: lz-change
---

## Intent

Opened with `/lz-change request-header-bar` and no further text, right after `body-code-editor` (M3 slice 1) merged.
The intent is M3 slice 2 of `context/foundation/roadmap.md`:

> Request header: save bar, request bar, edit banner — One save bar (folder, name, unsaved marker, New / Save as new /
> Save), one request bar with the coloured URL and icon buttons; Edit of a call shows the "Editing a copy" banner and
> "Not sent yet"; a template opens with its source named (Screens 01, 06, 10, 11)

## Boundary

**This change covers:**
- The save bar as one row above the request bar: folder picker, name, "Unsaved changes" marker, New / Save as new /
  Save (screen 06); the unlinked marker when the form holds an edited copy of a call (screen 10).
- The request bar: method dropdown and URL in one field; the URL drawn with the base address dimmed, the path bright
  and the query violet; an icon button for Copy as curl; Send with its icon (screen 01).
- Edit of a call: the "Editing a copy of call #…" banner with "Open the call", and the response area reading
  "Not sent yet" until the copy is sent (screen 10).
- A template opened into the form names its source (roadmap slice 2 outcome; screens 05 and 11 for the states).
- The save-bar and request-bar states drawn in screen 11 that belong to these two bars.
- The components this changes moved out of `src/renderer/app.tsx` into their own files (M3 exit criterion 6).
- e2e specs that locate the save bar, URL, method, curl or Send controls, ported inside this change.

**Explicitly not in this change:**
- Query, Headers, Form and Multipart editors, and moving `RequestForm`, `BodyEditor`, `RowsEditor`, `PartsEditor` out
  of `app.tsx` — M3 slice 3.
- The response panel's restyle (status pill, chips, "Request as sent" tab) — M3 slice 4. Only the "Not sent yet"
  state of an edited copy is in scope here.
- The call record page and its buttons — M3 slice 5.
- Environment pill, menu and dialog in the title bar — M3 slice 6.
- Keyboard shortcuts (send, save, ⌘K) — an open roadmap decision for this slice; not built unless the author decides
  for them at planning.
- Any change in `src/core/` or `src/server/`: what is sent, saved and recorded does not change. A need there re-cuts
  the slice.
- Saved sidebar folder rows, rename and delete — M3 slice 7.

## Notes

- Prior art: `context/archive/body-code-editor/record.md` (slice 1: the form is the source of truth; `replaced`
  marks form replacement, which the Edit banner also needs), `context/archive/workspace-shell/` (the first port of
  e2e journeys to a new structure; most of its cost was locators).
- Design file: `~/Documents/digital-pigeon.pen`, screens 01 (`pyg23`), 06 (`QBv1t`), 10 (`j3lWok`), 11 (`d7Mff`).
  Read through the Pencil MCP only.
- Calibration from the roadmap: about one day and one code-review pass per slice; keep accessible names stable
  where the design allows.
- Outcome (closed 2026-12-06): 5 of 5 phases verified; review verdict merge-with-fixes, F1–F3 fixed, F4–F6 accepted;
  four `/code-review` passes, their findings fixed, accepted or disputed, the last two fixes unreviewed by the
  author's choice. PR #19 merged into `main` on 2026-12-06.
