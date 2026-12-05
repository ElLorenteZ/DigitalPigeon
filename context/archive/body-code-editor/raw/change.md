---
change_id: body-code-editor
title: Edit the request body in the numbered code editor, with the body type picker on the tab row
status: closed
ticket: null
created: 2026-12-04
updated: 2026-12-05
closed: 2026-12-05
produced-by: lz-change
---

## Intent

Opened with `/lz-change body-code-editor` and no further text. The intent is M3 slice 1 of
`context/foundation/roadmap.md`, written on 2026-12-04 at the author's request ("Prepare a roadmap for aligning the
screens with pen.dev - high level"):

> Body in the code editor — Typing a JSON or XML body happens in a numbered, coloured editor; the body type picker
> sits on the tab row; send, save, Edit and replay carry the same text as before. (Screen 01)

## Boundary

**This change covers:**
- The request form's JSON, XML and Text body edited in an editable Monaco editor with line numbers and the app's
  Monaco theme, replacing the textarea (screen 01, "Request Body Editor").
- The body type picker (None, JSON, XML, Text, Form, Multipart) moved from its own "BODY" row onto the Query /
  Headers / Body tab row, right-aligned (screen 01, "Body Type").
- The form's body text kept in step with the editor model: typing, switching body type, New, opening a saved
  request, a template, or Edit of a call all show the right text, and what is sent, saved and recorded is
  byte-for-byte what the textarea produced.
- The components this touches moved out of `src/renderer/app.tsx` into their own files under `src/renderer/`
  (M3 rule).
- e2e specs that type into or read the body textarea, ported inside this change.

**Explicitly not in this change:**
- The save bar, request bar, coloured URL and edit banner — M3 slice 2.
- Query, Headers, Form and Multipart editors' restyle — M3 slice 3. Form and Multipart keep their current editors.
- Response panel and call record — M3 slices 4 and 5. The read-only response editor is reused, not restyled.
- Formatting or re-indenting the typed request body (a "Pretty" action on the request). Not in the design; the
  body is sent as typed.
- Any change in `src/core/` or `src/server/`: what is sent and recorded does not change.
- Keyboard shortcuts in the editor beyond Monaco's defaults — a decision for M3 slice 2.

## Notes

- Origin: roadmap "Not ordered yet" item from `workspace-shell` review F2 ("Needs the form's text state to live with
  an editable Monaco model"), moved to M3 slice 1 on 2026-12-04.
- Known risk, from `archive/editor-and-formatting`: Monaco's lazily loaded language support threw
  unregistered-service errors inside this app's renderer that a console-only listener missed; the CSP and zod
  `jitless` constraints apply (AGENTS.md "Not obvious from the code").
- Exit check for M3 that this change carries: `send.int.test.ts` T1.2/T1.3 cases unchanged and green.
- Outcome (closed 2026-12-05): 5 of 5 phases verified; review verdict merge-with-fixes, fix-now findings F1–F3 fixed
  and two `/code-review` passes applied; F4–F6 accepted. PR #18 open into `main`, not yet merged.
