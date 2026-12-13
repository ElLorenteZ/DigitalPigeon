---
change_id: follow-redirects
title: Follow HTTP redirects, with a per-request switch, recorded as one call with its hops
status: closed
ticket: null
created: 2026-12-13
updated: 2026-12-13
closed: 2026-12-13
produced-by: lz-change
---

## Intent

"The app should also support redirections."

Author's answers (2026-12-13): "Follow, with a toggle (Recommended)" — followed by default, up to 10 hops, with a
per-request "Follow redirects" switch saved with the request; 303 (and 301/302 after POST) turn into GET as browsers
do; Authorization and Cookie are dropped when the redirect goes to another host. "One call with its hops
(Recommended)" — one History entry: the request as sent, the final response, and the list of hops (each URL, status
and the request actually sent), shown in the call view; Replay sends the original request and follows again.

## Boundary

**This change covers:**
- The server follows 301, 302, 303, 307, 308 for a send and a replay when the request's switch is on (default on), up
  to 10 hops.
- Method and body rewriting by status, and credential headers dropped across hosts.
- The completion records the final response and every hop (the request sent and the response status and headers).
- The form's "Follow redirects" switch, saved with a saved request; the call view lists the hops.

**Explicitly not in this change:**
- Cookies set by a hop carried to the next (no cookie jar).
- Bodies of intermediate (3xx) responses: not stored.
- Drafts of unsaved edits: change `saved-request-drafts`.
- Search and History filters by redirect.

## Notes

- Today undici's `request` does not follow redirects (`src/core/send.ts:157`): a 3xx is recorded as the response.
- Outcome (2026-12-13): shipped in PR #36 (merge `742a533`). Redirects followed with hops recorded; switch per
  request; `/code-review` fixes in Phase 4; Copy as curl without `-L` accepted.
