---
change_id: follow-redirects
status: draft
produced-by: lz-plan
created: 2026-12-13
updated: 2026-12-13
revised: 2026-12-13 — plan review: an unparseable or non-http(s) Location is not followed
inputs: [change.md, author answers 2026-12-13]
---

# Plan: Follow HTTP redirects, with a per-request switch, recorded as one call with its hops

## Approach

The server follows redirects itself, inside `sendWireAndRecord` (`src/core/send.ts:114`), which both a send and a
replay go through (`replayCall`, `src/core/send.ts:252`). undici's `request` does not follow; the loop does: after a
response with status 301, 302, 303, 307 or 308 and a `location` header, while the switch is on and fewer than 10 hops
were followed, it drains the response body, builds the next request and sends it. Building it is a pure function,
`nextHop(wire, status, location)`, in a new `src/core/redirect.ts`:

- URL: `location` resolved against the current URL. A `location` that does not resolve, or resolves to a scheme other
  than `http:` or `https:`, is not followed: the 3xx is recorded as the response (plan review).
- Method and body: 303 becomes GET (HEAD stays HEAD); 301 and 302 after POST become GET; 307 and 308 keep method and
  body. A request that becomes GET drops its body and its `content-type` and `content-length` headers.
- Headers: the recorded list, with `host` set to the new URL's host; `authorization`, `cookie` and
  `proxy-authorization` dropped when the new URL's origin differs from the current one, and stay dropped after.

The send document still records the first request exactly as written on the wire (T1.3 unchanged), plus
`followRedirects: false` when the switch is off (absent means on, so every stored document keeps its meaning). The
completion records the final response, or the error, as now, and a `redirects` list: for each hop, the request sent
(method, URL, headers, whether a body was sent) and the response's status and headers. Bodies of 3xx responses are not
stored (change boundary). A replay sends the recorded first request and follows again according to the recorded switch.

The switch is `followRedirects` on the form's request (`RequestFormSchema`), stored with a saved request, compared by
"Unsaved changes", carried by Edit; the request form shows it as a checkbox. The call view and the response panel list
the hops above the response.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| undici's redirect interceptor (`interceptors.redirect`) | Hides the hops: the record could not show each request sent, and its header handling across hosts is not under this project's control or tests. |
| One History call per hop | Rejected by the author: "One call with its hops". |
| Hops as separate `completions` documents | Every reader of a call (History, search, groups, strip) assumes one completion per send. |
| Store 3xx bodies | Out of scope (change boundary); they are rarely read and would need body storage per hop. |
| A global setting instead of a per-request switch | Rejected by the author: a switch saved with the request. |

## Out of scope

- A cookie jar across hops; `Copy as curl` adding `-L` (the exported command does not follow: recorded as a known
  difference); search or History filters by redirect.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | undici `request` returns 3xx responses as they are, with `location` in `res.headers` (no following by default). | Phase 1's loop would never see a 3xx. | yes — the change's own note: today a 3xx is recorded as the response; Phase 1's first test shows it before code. |
| A2 | A stored document without `followRedirects` or `redirects` parses as before (optional fields). | Older calls would read as unreadable. | yes — checked by a T2.2 fixture test in Phase 1. |
| A3 | Draining the 3xx body (`res.body.dump()`) before the next request leaves no socket waiting. | Hops could stall on keep-alive. | no — Phase 1's 10-hop test would stall. |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | A send and a replay follow redirects, or not, and record the hops | `src/core/redirect.ts`, `src/core/send.ts`, `src/core/call-schema.ts`, `src/core/wire.ts` (WireInput flag), `src/core/redirect.test.ts`, `src/core/send.int.test.ts`, `src/core/replay.int.test.ts`, `src/core/call-schema.test.ts`, `test-support/capture-server.ts` | lz-tdd | `npm run test:unit && npm run test:integration` |
| 2 | The switch travels: form, saved request, send and Edit; the hops reach the renderer | `src/shared/ipc-contract.ts`, `src/server/ipc.ts`, `src/core/saved-request-store.ts`, `src/core/form-from-call.ts`, `src/renderer/request/form-state.ts`, integration tests | lz-tdd | `npm run test:integration && npm run test:unit` |
| 3 | The form shows the switch; the call view and response panel list the hops | `src/renderer/request/*.tsx`, `src/renderer/response/completion-view.tsx`, `src/renderer/call/call-panel.tsx`, `e2e/redirects.spec.ts`, `context/foundation/test-strategy.md` | lz-e2e | `npx playwright test e2e/redirects.spec.ts --repeat-each=3`, then the full gates and `/code-review` |

### Phase 1 — following on the server

**Verification:**

```
$ npm run test:unit && npm run test:integration
expected: redirect.test.ts — each status × method (GET, POST, HEAD, PUT) gives the method and body the table above
says; a relative Location; an unparseable Location and a `file:` one are not followed; host rewritten; credentials dropped across origins and kept on the same origin; dropped
credentials stay dropped when a later hop returns to the first origin. send.int.test.ts against two capture servers —
a 302 chain of 3 is followed and recorded (first request exact, hops with their requests as received, final response);
10 hops are followed and the 11th 3xx is recorded as the response; switch off records the 3xx; a network error on a
hop records the error with the hops before it; Authorization reaches the first server only. replay.int.test.ts — a
replay follows again, and a call recorded with the switch off is replayed without following. call-schema.test.ts — a
v1 document without the new fields parses (T2.2). Each guard shown red (rules 3, 9).
```

**Executor:** lz-tdd — a pure rule table plus the wire (T1.3's layer).

### Phase 2 — the switch end to end

**Verification:** integration: a saved request keeps `followRedirects: false`; `send` and `replay` operations honour
it; `getCall` returns `redirects`. Unit: `changedParts` names the switch; `formFromCall` carries it.

**Executor:** lz-tdd.

### Phase 3 — the switch and the hops on screen

**Verification:** `e2e/redirects.spec.ts`: (a) a send to a redirecting path shows the final response and the hops
(statuses and URLs); (b) with the switch off the 3xx shows; (c) the switch is saved with the request and marked as an
unsaved change; (d) the call view of a followed call lists the hops. Full gates; T1.3 and T2.7 rows updated (rule 4);
`/code-review` (rule 5).

**Executor:** lz-e2e.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Credentials leak to another host | medium | high | Pure rule tested per case; integration checks what the second server received |
| A redirect loop holds a send | low | medium | 10-hop limit, each hop under the existing timeouts |
| The timeout budget is per hop, so a chain can take 10× as long | medium | low | Accepted; Cancel still aborts the chain (one signal) |

## For the reviewer

- The credential rule's origin comparison (scheme, host and port).
- Phase 2 touches the saved-request document schema (`followRedirects` optional).
