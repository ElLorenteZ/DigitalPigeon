---
change_id: html-response-preview
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-18
updated: 2026-12-18
reviewed: working tree against origin/main (merge-base e05f96a), 12 files changed outside context/ plus ADR 0005; 5 phases
delegated-to: nothing — general correctness is UNREVIEWED
---

# Review: Toggle an HTML response body between code and an inert rendered preview

## Verdict

**merge-with-fixes** — every phase is done with command output and every drift is recorded, but the new scenarios
break two standing lessons (positional History reads; a T2.9 row not updated) and three assertions were never shown
red; F1–F4 are cheap and fix-now.

This review ran in the same session that planned and built the change (lz-build, lz-tdd, lz-e2e). The reviewer wrote
the code under review.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does
**not** cover general code correctness — logic errors, edge cases, efficiency, idiom.

General correctness has NOT been reviewed. Run `/code-review` before merging (standing lesson "Run code review once
more on the code that the last round of review fixes produced": run it again after any fixes it leads to).

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 5/5 | `diff-vs-plan.sh`: every changed file is named in `plan.md`; the one named path not changed, `src/server/`, is named as unchanged (CSP reference, rejected option 3). Four divergences, all recorded in `progress.md` (3 decision, 1 defect resolved by plan revision 3). |
| Convention compliance | 4/5 | ADR 0003 / 0005 and `AGENTS.md:15-19` hold: no CSP change, the only rendered form is `<iframe sandbox="">` + `srcdoc` with the `<base>` prefix (`body-view.tsx:118-130`). `npm run lint` passes after the `AGENTS.md` edit. ADR 0005 was marked accepted by inference from a planning answer (F6, accepted). |
| Lessons compliance | 2/5 | Applied: "Show each test red" (most mechanisms), "Update a test-strategy row" (T1.8), "Write invisible characters as escapes" (`grep` finds no BOM in src/e2e/test-support), "Restore every stubbed operation" (no stubs). Broken: "Read History … only when the scenario controls what History lists" (F1), "Update a test-strategy row" for T2.9 (F2), "Show each test red" for three assertions (F3), "List what a spike did not try" (F4). |
| Verification completeness | 4/5 | 5 of 5 phases `done` with the plan's commands and their output, red runs, and repeat counts (body-safety 6×, bodies 5× and 11×, full suite 234 passed). Red-run records omit the pre-run mutation count the red-run lesson asks for (F5). |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Phase 3 T2.9: body area in view after each click | Also scrolls the Code body into view and asserts it before the first click (start position varied 452/498 px across runs) | yes — Phase 3 entry | decision |
| Phase 4 A7: record requests to the app server, assert exactly `GET /x` | Request recording cannot see the out-of-process frame; replaced by one console error at `${origin}/x` with 403/404 | yes — Phase 4 blocked entry; plan revision 3 | defect (resolved by revision) |
| Phase 4 red run 2 fails at `frame.url()` | `frame.url()` stayed `about:srcdoc` on a navigated frame; a visible-preview assertion was added and the red run fails there | yes — Phase 4 done entry | decision |
| Phase 5: Code keeps the current rebuild path | `setView` skips the rebuild when switching to or from Preview | yes — Phase 5 entry | decision |
| Phase 4: Cmd+click "on the body's URL link" | The T1.8 body had no link; a `#follow` link to the capture server was added, so the Cmd+click tab loads offline | yes — listed under Changed in the Phase 4 entry | decision (implementation detail) |
| Phase 3: paged bodies | No Code/Preview on paged bodies until Phase 5 | yes — Phase 3 Notes | within plan (Phase 3 is "under 1 MiB") |

No unrecorded drift found.

## Findings

### F1 — New scenarios read History by position and by count

- **Severity:** major
- **Where:** `e2e/bodies.spec.ts:620`, `:667` (`history().first()`); `sendHtml` and `sendPagedHtml` via `sendAndSeeNewRow`
  (`toHaveCount(before + 1)`)
- **Category:** lesson
- **Finding:** Standing rule "Read History in a scenario only when the scenario controls what History lists": new
  scenarios open the call with `history().first()` and wait on `count + 1` without setting the Environment select.
  Each URL is unique to the run (`Date.now()`), so a filter by that URL is available.
- **Disposition:** fix now
- **Because:** standing lesson; the failure it predicts shows only in the full suite.

### F2 — T2.9's coverage cell does not name the Code / Preview scenario

- **Severity:** major
- **Where:** `context/foundation/test-strategy.md:66`
- **Category:** lesson
- **Finding:** Standing rule "Update a test-strategy row's coverage cell in the change that adds the coverage": Phase
  3 adds a T2.9 scenario (`bodies.spec.ts:581`, switching Code / Preview keeps the body in view); the T2.9 row is
  unchanged. T1.8 was updated.
- **Disposition:** fix now
- **Because:** standing lesson; one cell and the `revised:` line.

### F3 — Three assertions recorded as covering a mechanism were never seen red

- **Severity:** major
- **Where:** `e2e/bodies.spec.ts:514` (Body tab reads "HTML"; no Pretty / Raw for HTML), `:598` (no Code / Preview on
  the request body as sent)
- **Category:** lesson
- **Finding:** Standing rule "Show each test red with the behaviour it protects removed". The Phase 2 red run removed
  only the grammar import (token spans). The `html: 'HTML'` label and `BodyViewLabel`'s `html` branch were never
  removed in a run. The request-as-sent check went red before implementation only through its response-side guard;
  its request-side assertion passed then, because no switch existed anywhere, and was never run with `preview` passed
  on `request-as-sent.tsx`.
- **Disposition:** fix now
- **Because:** standing lesson; three red runs against existing scenarios, no new code.

### F4 — The spike record has no "Not tried" entry

- **Severity:** major
- **Where:** `context/changes/html-response-preview/spike-inert-frame.md`
- **Category:** lesson
- **Finding:** Standing rule "List what a spike did not try": the record has no Not tried list, and `plan.md` A1 reads
  "verified, spike A" without naming the host (a standalone Node page server, not this app's server). Untried states
  include the app's own server and session cookie, Playwright request observation of the frame (which failed in Phase
  4), browsers other than Playwright's bundled Chromium, and a frame navigated by a body's `target="_self"` link inside
  the app.
- **Disposition:** fix now
- **Because:** standing lesson; the archive record inherits the spike's claims. A Not tried section is an addition, not
  a rewrite of the result.

### F5 — Red-run entries do not record the mutation count before each run

- **Severity:** minor
- **Where:** `progress.md` Phase 2–5 red runs
- **Category:** verification
- **Finding:** Standing rule "Confirm a red run ran the targeted tests against the mutated code": entries record the
  restore count after each run but not a count of the mutated text before it, and do not state the rebuilds.
- **Disposition:** accept
- **Because:** each mutation was applied by a script that asserted exactly one match before writing; every red run
  used `npm run test:e2e`, which builds first, as did the first run after each restore; each recorded output names the
  test and the assertion it failed on. The substance of the rule held; the record is thinner than its Check asks.

### F6 — ADR 0005 was marked accepted from a planning answer

- **Severity:** minor
- **Where:** `context/foundation/decisions/0005-response-bodies-render-only-in-a-sandboxed-srcdoc-frame.md:4-6`
- **Category:** convention
- **Finding:** `lz-adr` keeps an ADR `proposed` until a human accepts it. ADR 0005 was written `accepted`, deciders
  `author`, from the planning answer "Sandboxed frame + amend".
- **Disposition:** accept
- **Because:** the author confirmed on 2026-12-18 that it stays accepted.

## Lessons candidates

- **A sandboxed `srcdoc` frame runs out of process in Chrome, and Playwright's request events do not report its
  requests.** Phase 4 (plan revision 3). Generalises to any e2e check that observes traffic from a sandboxed or
  cross-origin frame. No prior incident known.
- **`frame.url()` does not change when a frame is navigated to a browser error page.** Phase 4 red run 2. A
  visible-content assertion caught it. No prior incident known.
- **A T2.9 viewport assertion depends on where the result lands after Send, which varies by tens of pixels between
  runs.** Phase 3 (2 failures in 21 runs). The JSON T2.9 scenario (`bodies.spec.ts:194`) has the same exposure. No
  failure of that scenario is recorded.

## For the archive record

- An HTML response gets Code | Preview; Preview is `<iframe sandbox="">` fed by `srcdoc` with a `<base target="_blank">`
  prefix under the unchanged CSP (ADR 0005). A paged body previews the pages loaded, with a note.
- T1.8 observes Preview inside the frame. It cannot see a successful request from the frame to the app's server (the
  frame is out of process); this was accepted in plan revision 3.
- Surprises: the frame is out of process; `frame.url()` misses an error-page navigation; Cmd+click opens a tab with
  `opener === null` despite the sandbox (accepted as the user's act).
