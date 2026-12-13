---
change_id: follow-redirects
produced-by: lz-e2e
plan: plan.md
updated: 2026-12-13
---

# Progress: Follow HTTP redirects, with a per-request switch, recorded as one call with its hops

## Phase 1 — A send and a replay follow redirects, or not, and record the hops

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

**Changed**
- `src/core/redirect.ts` (new) — `REDIRECT_STATUSES`, `nextHop(wire, status, location)`.
- `src/core/call-schema.ts` — `followRedirects: false` (optional) on the send; `RedirectHopSchema` and optional
  `redirects` on every completion (and its summary).
- `src/core/send.ts` — `sendWireAndRecord` loops while a 3xx with a Location yields a next hop, the switch is on and
  fewer than `MAX_REDIRECTS` (10) were followed; it drains the 3xx body (`res.body.dump()`), records the hop, and the
  completion (response or error) carries the hops. `SendOptions.followRedirects`; a replay uses the recorded switch.
- `test-support/capture-server.ts` — `respondBy(answer)`: an answer per request.
- Tests: `src/core/redirect.test.ts` (16), `src/core/redirect.int.test.ts` (7), `src/core/call-schema.test.ts` (2).

**Red runs**

`redirect.test.ts` first failed on the missing module, then against a stub returning null: 14 failed on behaviour.
`redirect.int.test.ts` failed 7 of 7 before the loop: `expected 302 to be 200` — undici returns a 3xx as it is (A1
settled). Guards removed (counted first):

```
--- credentials kept across origins        count=1   × credentials … dropped on another; × … stay dropped …
--- body headers kept                      count=1   × 303 after POST/PUT …, × 301/302 after POST …
--- any scheme followed                    count=1   × a Location that does not resolve, or not to http(s) …
--- 303 keeps method                       count=1   × 303 after POST, × 303 after PUT
--- POST kept on 301/302                   count=1   × 301 after POST, × 302 after POST
--- host not rewritten                     count=1   × a relative Location resolves …, and host follows it
--- unparseable Location followed          count=1   × a Location that does not resolve …
--- redirects field removed (schema)       count=1   × a send with the switch off, and a completion with its hops, parse
--- switch ignored (send)                  count=1   × with the switch off the 3xx is the response …
--- no hop limit (send)                    count=1   × 10 hops are followed; the 11th redirect …
--- error without hops (send)              count=1   × a hop that fails is recorded as the error, with the hops …
--- replay forgets the switch              count=1   × a call recorded with the switch off is replayed without following
```

A first run of the replay guard passed: the `-t "redirect"` filter skipped the replay tests; rerun with `-t replay`.

**Verification**

```
$ npm run test:unit && npm run test:integration
      Tests  584 passed (584)
      Tests  478 passed (478)
```

PASS

**Drift:** decision — a hop records the request sent next with the status and headers of the response that led to it
(the plan said "the response's status and headers"); the final response is the completion's own.

## Phase 2 — The switch travels: form, saved request, send and Edit; the hops reach the renderer

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

**Changed**
- `src/shared/ipc-contract.ts` — `RequestFormSchema.followRedirects` (optional boolean); the hops reach the renderer
  through the completion schema unchanged.
- `src/server/ipc.ts` — the send operation passes `followRedirects: false` as an option.
- `src/core/wire.ts` — `WireInput.followRedirects` (ignored by `buildWireRequest`).
- `src/core/saved-request-store.ts` — the stored request keeps `followRedirects: false`; drafts share the schema.
- `src/renderer/request/form-state.ts` — `changedParts` names `redirects` (absent reads as on).
- Tests: `ipc.int.test.ts` (send on and off, saved request keeps the switch); `form-state.test.ts` (redirects part).

**Red runs**

Both failed first: unit (no `redirects` part), integration (`Cannot read properties of undefined` — the strict send
schema refused the field). Guards removed: send option dropped → ×; saved request drops the switch → ×; unsaved ignores
the switch → ×.

**Verification**

```
$ npx vitest run --project unit src/renderer/request/form-state.test.ts   → 49 passed
$ npx vitest run --project integration src/server/ipc.int.test.ts src/core/saved-request-store.int.test.ts   → 64 passed
```

PASS

**Drift:** decision — Edit carries the switch in the renderer (`editCall`), not in `formFromCall`: the switch is on
the send document, which `formFromCall` does not receive. No unit test for it; no e2e scenario either.

## Phase 3 — The form shows the switch; the call view and response panel list the hops

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

**Changed**
- `src/renderer/request/request-form.tsx` — "Follow redirects" checkbox at the end of the request's tab row.
- `src/renderer/response/completion-view.tsx` — `RedirectList` (`data-testid="redirects"`) under the header in the
  workspace layout, in the error branch, and at the top of the call view's stacked layout.
- `src/renderer/app.tsx` — Edit keeps the call's switch.
- `src/index.css` — `.follow-redirects`, `.redirects`.
- `e2e/redirects.spec.ts` (new) — (a)–(d).

**Red runs**

Before the code: no checkbox ((a)–(c)), no list ((d)). Guards removed (red.py, counted first):

```
=== switch not wired → (b)               count=1   uncheck failed (line 60)
=== list missing in the workspace → (a)  count=1   "302" not found (line 53)
=== list missing in the call view → (d)  count=1   "GET …/r-end" not found (line 102)
```

**Verification**

```
$ npm run build && npx playwright test e2e/redirects.spec.ts --repeat-each=3
  12 passed (5.4s)
$ npm run typecheck · lint · test:unit · test:integration
(no errors) · Finished … 155 files · Tests 585 passed · Tests 479 passed
$ npm run test:e2e
  7 failed, 219 passed (1.2h)   — load average up to 17; "Database: not running" mid-run
$ each failing file alone (environment-history, open-call-failures, saved-last-response, saved-requests, search)
  7 · 7 · 27 · 20 · 11 passed    (saved-last-response and saved-requests passed on the third run, at load 3–8)
```

The failing scenarios are delete, database-up and 17 MiB scenarios with no redirect; two runs at load 8–17 failed
them again (the app's database status read "not running"), the third at lower load passed. Recorded as environment
(lessons, 2026-12-09).

PASS

**Drift:** none

## Phase 4 — /code-review fixes (review.md F1)

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

Not in `plan.md`: `/code-review` found 6 items; 5 fixed, 1 disputed (review F1).

**Changed**
- `src/core/redirect.ts` — a typed `Host` is kept while the origin is; the body is sent again whenever the method is
  unchanged and the status is not 303 (a GET body on 307/308 too); headers whose names read as secrets
  (`SECRET_NAME`: auth, token, api-key, secret, session, password, credential) are dropped across origins with the
  credentials; a hop's URL drops its fragment.
- `src/index.css` — `.follow-redirects` uses `--muted`.
- `src/core/redirect.test.ts` — four tests.

**Red runs**

The four tests failed first. Guards removed (counted first): typed host replaced → ×; secret names kept → ×; fragment
kept → ×; GET body dropped on 307 → ×.

**Drift:** decision — secret headers are matched by name pattern, which can miss a secret named otherwise (recorded
in the code and the review).

**Verification**

```
$ npm run typecheck · lint · test:unit · test:integration
(no errors) · Finished … 155 files · Tests 589 passed · Tests 479 passed
$ npm run test:e2e
  226 passed (3.4m)
$ npx playwright test e2e/redirects.spec.ts --repeat-each=3
  12 passed (5.3s)
```

PASS
