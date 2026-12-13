---
change_id: follow-redirects
title: Follow HTTP redirects, with a per-request switch, recorded as one call with its hops
produced-by: lz-archive
archived: 2026-12-13
change-opened: 2026-12-13
ticket: null
verdict: merge (lz-review); /code-review fixes in Phase 4, no second pass
outcome: shipped
milestone: none (author request)
branch: follow-redirects (PR #36, merge 742a533)
raw: raw/
---

# Follow HTTP redirects, with a per-request switch, recorded as one call with its hops

## 1. What was built

Sends and replays follow 301, 302, 303, 307 and 308 up to 10 hops, unless the request's "Follow redirects" switch is
off. One History call holds it all: the send records the first request exactly as written on the wire (and
`followRedirects: false` when off); the completion records the final response (or error) and `redirects`, one entry
per hop: the request sent next (method, URL, headers, whether the body was sent again) and the status and headers that
led to it. The workspace response and the call view list the hops. The switch is saved with a saved request, named by
"Unsaved changes", and kept by Edit; a replay follows according to the recorded switch.

Per hop (`nextHop`, `src/core/redirect.ts`): 303 becomes GET (HEAD stays); 301/302 after POST become GET; otherwise the
method and body are kept, a GET body too. A body dropped takes `content-type`/`content-length` with it. `host` is kept
while the origin is (a typed virtual host survives), set from the URL on another origin. Across origins,
`authorization`, `cookie`, `proxy-authorization` and headers named like secrets are dropped and stay dropped. A
Location that does not parse, or is not http(s), is not followed; the fragment is not recorded.

**Differs from the plan:** code review added the Host, GET-body, secret-header and fragment rules; Edit carries the
switch in the renderer, since `formFromCall` does not see the send document.

## 2. Why this approach

Following inside `sendWireAndRecord` serves send and replay with one loop and keeps T1.3's guarantee for the first
request; recording hops on the completion keeps "one send, one completion", which History, search, groups and the
strip assume. A pure `nextHop` puts every rule where a unit test can name it.

## 3. What was rejected

- **undici's redirect interceptor.** Hides the hops and owns the cross-host header rules.
- **One History call per hop** (author). Would split one user action into several records.
- **Hops as separate `completions` documents.** Breaks the one-completion-per-send assumption everywhere.
- **Storing 3xx bodies.** Out of scope; rarely read.
- **A global setting.** The author chose a switch saved per request.
- **`-L` in Copy as curl.** Out of scope; the exported command does not follow (known difference).

## 4. Surprises

- undici returns a 3xx as it is (assumption A1, confirmed by the first red run: `expected 302 to be 200`).
- A red run passed because the `-t` filter skipped the tests it was meant to break (the replay describe's name lacks
  the word); rerun with the right filter.
- Full e2e runs under load (up to 17, MongoDB reported "not running" mid-run) failed unrelated delete and database
  scenarios; each passed alone at normal load, and the suite passed in 3.4 min.

## 5. What still stands

- Load-bearing: `nextHop` and the loop in `src/core/send.ts` (`firstValue(location)`, `res.body.dump()`,
  `MAX_REDIRECTS`, hops on errors); the optional schema fields (older documents parse unchanged).
- Known limits: secret headers are matched by name (`SECRET_NAME`), so a secret named otherwise follows a cross-origin
  redirect; timeouts apply per hop; no cookie jar across hops; Copy as curl does not follow.
- Tests: `src/core/redirect.test.ts` (20), `src/core/redirect.int.test.ts` (7), `e2e/redirects.spec.ts` (4).
