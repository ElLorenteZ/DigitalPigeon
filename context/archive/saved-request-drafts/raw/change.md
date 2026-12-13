---
change_id: saved-request-drafts
title: Keep unsaved edits of each saved request across switching and reloads
status: closed
ticket: null
created: 2026-12-13
updated: 2026-12-13
closed: 2026-12-13
produced-by: lz-change
---

## Intent

"The application should remember the state of currently editted saved template."

Author's answer (2026-12-13), "Both (Recommended)": each saved request keeps its own unsaved draft: switching to
another request and back restores the edits, and a page reload restores the request being edited with its edits. The
draft goes when the request is saved or the draft is discarded.

## Boundary

**This change covers:**
- A per-saved-request draft of unsaved edits (request, name, folder choice), stored by the server (AGENTS.md: storage
  lives in the server only).
- Opening a saved request with a draft restores the draft; "Unsaved changes" still compares against the stored request.
- After a reload, the saved request that was open is opened again, with its draft.
- Save and an explicit discard remove the draft; deleting the saved request removes it too.

**Explicitly not in this change:**
- Drafts for unlinked forms (New, an Edit copy of a call, a template): only saved requests. A separate change if wanted.
- Picked files that were not saved: a file part is kept only once it is stored, as Save stores it.
- Following redirects: the second request of the same message, change `follow-redirects`.
- Undo history inside the form.

## Notes

- "saved template" read as saved request (the Saved sidebar), as in `saved-last-response`.
- Outcome (2026-12-13): shipped in PR #35 (merge `4735390`). Drafts per saved request, reopen after reload; two
  `/code-review` passes fixed (Phases 4–5); 400 ms reload gap and reopen-after-view-change accepted.
