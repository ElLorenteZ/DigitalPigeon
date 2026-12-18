---
produced-by: lz-lessons
updated: 2026-12-18
standing-rules: 10
---

# Lessons

Standing rules are loaded as priors by framing, planning, review and debugging. They are
capped at 20 deliberately — a long file is a diluted file. The observation log is read on
demand and binds nothing.

## Standing rules

### Probe what undici does before a plan relies on it

- **Rule:** Before a plan relies on what undici writes or refuses for a new request shape, send that shape
  to `test-support/capture-server.ts` and record the result. A claim covering everything undici refuses
  cites undici's source for the version pinned, not a sample of inputs.
- **Because:** undici rewrites, reorders, re-encodes and refuses headers according to their name and value,
  so a request passed to it is not the request sent. A record built on an assumption about this states
  something false about the wire, and records are immutable.
- **Incidents:** send-and-record (2026-11-03: `Host` lowercased, `connection` and `content-length` added,
  `connection: close` forced on `HEAD`), preview-replay-export (2026-11-06: non-ASCII values refused or sent
  as latin1, against a written prediction of UTF-8; `Transfer-Encoding`, `Keep-Alive`, `Upgrade` and `Expect`
  recorded and then refused, and a typed `Connection` recorded but not sent, because phase 1's probe tried
  characters and not names)
- **Promoted:** 2026-11-06
- **Check:** The plan's Assumptions cite a probe or a T1.3 case for every new method, body type or header
  rule. A claim of "everything undici rejects" cites `processHeader` in undici's `core/request.js`.

### List what a spike did not try, and cite it only for what it tried

- **Rule:** A spike record states which inputs and states it did not try. A plan's assumption that cites a spike
  claims only what the spike ran. For a call that can fail, the untried list covers each state the call can be made
  in, such as before, during and after a stream ends.
- **Because:** A spike runs a few cases, and its verdict reads as covering the whole assumption. A plan then builds
  on "holds", and the gap surfaces in plan review or code review, after more depends on it.
- **Incidents:** preview-replay-export (2026-11-06: `spike-curl-export.md` held for one URL and one set of header
  values; `?filter[a]=1` fails and `?a={1,2}` sends two requests without `--globoff`), request-bodies-and-storage
  (2026-11-07: `spike-gridfs-streaming.md` called `abort()` only before a stream ended and the driver refuses it
  afterwards, so a failed `finish()` left its chunks; range reads ran only with chunks present, and a read with them
  removed returns short with no error), editor-and-formatting (2026-11-08: `spike-monaco.md` ran Monaco in a bare Vite and
  Electron app and listed "This repository's renderer" as not tried; plan revisions 2 to 4 still marked "no worker
  requested" verified, two plan reviews accepted it, and in this renderer the editor worker fell back to `blob:` and the
  CSP blocked it)
- **Promoted:** 2026-11-07. Check sharpened 2026-11-08 after the third incident, in which a Not tried list existed and
  named the gap.
- **Check:** Each `spike-*.md` has a "Not tried" entry. Each plan assumption citing a spike uses wording the
  spike's output supports, and a phase relying on an untried state has a test for it. An assumption marked
  verified from a spike names the host the spike ran in (for example "a bare Vite build", "a standalone script") and
  the Not tried items it depends on; when it depends on any, it reads "partly verified" and names the phase that
  checks the rest.

### Show each test red with the behaviour it protects removed

- **Rule:** A test or scenario recorded as verifying a mechanism (a guard, a refresh, a rule a fix added) is run once
  with that mechanism removed or reverted, and the ledger records the assertion that failed. A red run that fails
  before reaching the assertion (an element not found, a missing function) does not count. A plan's verification
  names, for each such mechanism, what a user or caller observes differently without it. A verification command
  in a plan (a `curl`, a script) that is recorded as showing a guard is a scenario under this rule.
- **Because:** A test can reach its assertion by a path the broken code also takes. It then passes with the behaviour
  gone, reads as coverage, and the gap surfaces only when someone breaks the code on purpose.
- **Incidents:** preview-replay-export (2026-11-06: `a replay sends the recorded list even when wire.ts would build
  another` passed with replay rebuilt through `wire.ts`, because the rebuild kept the typed value; found by mutation),
  history-status-filter (2026-11-24: the planned scenario "with 404 selected, a 200 send appears in the responses
  strip" passed without the refresh fix, because every completed send already bumps `dataVersion`; found in plan
  review, and the replacement scenario was confirmed red with the old refresh key), containerized-application
  (2026-11-30: plan.md's `localhost` refusal check `curl -b dp.jar http://localhost:…` returned 403 with the `Host`
  check removed too, because curl does not send a cookie stored for `127.0.0.1` to `localhost` and the cookie check
  refused it first; found during the build, and a command sending the cookie explicitly was added)
- **Promoted:** 2026-11-24. Rule extended to plan verification commands 2026-11-30 after the third incident.
- **Check:** For each mechanism `progress.md` claims a test covers, the entry holds a run with the mechanism removed
  and the failing assertion's expected/received lines. A red run that stopped on a missing element or function is
  not that run.

### Update a test-strategy row's coverage cell in the change that adds the coverage

- **Rule:** A change that adds or extends a test for a risk listed in `context/foundation/test-strategy.md` updates
  that row's coverage cell in the same change, naming the file and what it now covers, and adds the frontmatter
  `revised:` line.
- **Because:** Plans, plan reviews and reviews read the row to decide what is covered. A row left behind reports
  coverage missing that exists, or names less than exists, so the next change on that risk plans a test that is
  already there or skips one it assumes is.
- **Incidents:** history-search, environment-aware-history and history-status-filter (2026-11-24: T2.3 still read
  "gap" after all three added integration coverage; found in history-status-filter's review, F4), containerized-application
  (2026-11-30: the `/code-review` fixes added five `DP_TOKEN` character-set refusals and the e2e environment clearing,
  and T1.9 still read "32+ characters"; found in the second lz-review pass, F4)
- **Promoted:** 2026-11-30
- **Check:** For each test file in the diff that a test-strategy row cites, or that covers a risk a row names, the row's
  coverage cell names the file and the added cases, and the frontmatter has a `revised:` line for the change.

### Run code review once more on the code that the last round of review fixes produced

- **Rule:** After fixes for `/code-review` findings are applied, run `/code-review` again on the code as it will merge.
  Repeat after each round that changes behaviour. The change's `review.md` records which pass covered the last fixes,
  or, where the author stops, names the fixes no pass has reviewed.
- **Because:** A fix is new code written to answer one finding, and its tests are written to that finding. It is
  checked against the case that was reported, not against the code around it, so it can break a neighbouring case.
  Only a review of the fixed code sees the fix in place.
- **Incidents:** saved-request-folders (2026-11-30: the CR4 race fixes for a folder deleted during a save produced
  R1, a Save that took an existing request out of its folder, and R2, a folder delete that deleted a request moved in
  late; found by the second pass), saved-request-folders (2026-12-02: the S6 fix's message for case-duplicate folders
  told the user to delete one, and a folder delete also deletes its saved requests; rename was refused in that state;
  found by the fourth pass as T3). Different mechanisms: a race between two writes, and a user-facing remedy that
  pointed at a destructive action.
- **Promoted:** 2026-12-02. The 2026-11-07 observation named this as the incident that would justify the rule.
- **Check:** `review.md`'s `delegated-to` names a `/code-review` pass run after the last fix round, or lists the fixes
  that no pass covered, with the author's decision to stop.

### Write invisible characters in source as escapes

- **Rule:** In source and test files, write a byte order mark and other characters that do not render (zero-width
  spaces and joiners, non-breaking spaces) as escapes, such as `'\uFEFF'`, never as the literal character. After a
  tool writes or formats such a file, search it for the literal bytes.
- **Because:** A literal U+FEFF looks the same as no character in editors, diffs and review, and it passes typecheck,
  lint and tests. A reader cannot tell a test about a BOM from a test about plain text, and an editor that strips
  the character silently changes the test. In this project such characters have come from more than one source: a
  formatter rewriting escapes, an agent's file writes, and an edit script whose own string literal turned the escape
  into the character (a Python `'\uFEFF'` without a raw string or doubled backslash).
- **Incidents:** editor-and-formatting (2026-11-08: `oxfmt --write` turned escapes in `src/core/body-format.test.ts`
  into 4 literal U+FEFF characters, review F7, accepted; the same change left 2 in `src/renderer/app.tsx`),
  saved-requests-and-environments (commit 41d00ed: 1 literal U+FEFF in `src/core/saved-request-store.int.test.ts:77`,
  not noticed by its review), body-code-editor (2026-12-04: the agent's Write tool put literal U+FEFF into
  `body-text.ts`, `body-text.test.ts` and `e2e/body-editor.spec.ts`; caught by a byte search and replaced),
  response-panel (2026-12-08: an agent file write put one literal into `e2e/bodies.spec.ts:490`; caught by the
  check in phase 6), html-response-preview (2026-12-17: Python edit scripts wrote 4 literals into
  `src/renderer/response/preview-document.ts` and its test; its review did not run the check; found by
  fix-preview-review-nits review F1 on 2026-12-18 and replaced). Different mechanisms: a formatter, file writes in
  three changes, and an edit script's string literal.
- **Promoted:** 2026-12-05. On that date `oxfmt` (the version installed) kept a `'\uFEFF'` escape unchanged when it
  formatted `body-text.ts`, so the formatter's part may no longer apply.
- **Check:** `LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support` prints nothing. The 7 older literals in
  `app.tsx`, `body-format.test.ts` and `saved-request-store.int.test.ts` were replaced in body-code-editor on
  2026-12-05; the check was clean after that.

### Read History in a scenario only when the scenario controls what History lists

- **Rule:** In an e2e scenario, find a History row by text unique to the scenario's run (`filter({ hasText })` on its
  URL), not by position. Take a History count, or wait for `count + n`, only where the scenario itself has set what
  History lists — the Environment select and the status filter — and no other send is in flight.
- **Because:** History changes without the scenario acting: it refetches after a select change, a poll lists an
  in-flight call, and it lists only the environment the select shows, which an earlier scenario may have left
  chosen. A position or a count read across one of those changes passes or fails by timing or by test order, and
  the failure shows only in the full suite.
- **Incidents:** environment-aware-history (2026-11-23: two `environments.spec.ts` scenarios counted rows straight
  after a select change while History refetched; they failed only in the full suite; observation log entry of that
  date), request-header-bar (2026-12-06: a scenario clicked `history().nth(1)` while a poll was still listing an
  in-flight call, and opened the wrong call; and `sendTo` waited for History to grow by one while the scenario
  before it had left the select on its own environment, so the new call was not listed — failed in the full suite
  only). Different triggers: a refetch, a poll, a filter left by another scenario.
- **Promoted:** 2026-12-06, from the review's lessons candidates (`request-header-bar/review.md`).
- **Check:** In new or changed scenarios, every `history().nth(…)` or `history().count()` / `toHaveCount(before + n)`
  sits after the scenario sets the Environment select (and the status filter, if it was used) and with no send in
  flight; other History lookups filter by a URL unique to the run.

### Run a check that predicts what an action will do on the input that action builds

- **Rule:** A renderer check that predicts the result of Send, Save or an export (a refused row, an unsaved marker)
  runs on the request the action itself builds — `requestOf(form)` — and calls the action's own functions where they
  exist, instead of checking the form as typed or copying rules. Its test compares the check with the action's
  function on the same input, including a form that the filtering changes (a nameless row, an unpicked file part).
- **Because:** `requestOf` drops nameless rows and unnamed or unpicked parts before Send and Save. A check on the form
  as typed, or on a copy of the rules, agrees with the action on ordinary input and disagrees only where the
  filtering or a later rule change applies. A parity test fed the same unfiltered input to both sides stays green.
- **Incidents:** request-header-bar (2026-12-06: "Unsaved changes" was planned on the `RequestForm` shape and moved to
  `requestOf(form)` in phase 2; code review then found the baseline side not passed through `requestOf`, so a
  request stored with a nameless row opened as unsaved — shown red at `request-header.spec.ts:592`),
  request-editors (2026-12-07: plan revision 1 checked refused headers on the form as typed, which marked a typed
  `Content-Type` as refused when the only multipart part was unpicked and Send would accept it; caught by plan
  review). Different mechanisms: a compare against Save, and a refusal check against Send.
- **Promoted:** 2026-12-08, from the review's lessons candidates (`request-editors/review.md`).
- **Check:** For each renderer function in the diff that predicts an action's result, its input is built by
  `requestOf` (or the action's own builder), and its test holds a case where the filtering changes the outcome.

### Confirm a red run ran the targeted tests against the mutated code before reading its result

- **Rule:** Before reading a red run, confirm three things: the mutation applied (count the mutated text in the
  file), the targeted tests ran (the runner's output names them, so a filter did not skip them) and they failed on an
  assertion, not on a parse error or "no tests". For e2e, the build under test is rebuilt after the mutation and
  rebuilt again after it is restored. Restore the mutation after the run. A red run that fails any of these is not a
  result.
- **Because:** Each check failed once and produced a false reading. The formatter reflows code after it is written,
  so a replacement copied from the source as first written can match nothing; a `-t` filter that matches no test
  name skips the target; a mutation that breaks the syntax fails every test for the wrong reason; and a restore of
  the source leaves the mutated build in place for the next e2e run.
- **Incidents:** call-record (2026-12-09: replacement targeted a line `oxfmt` had joined), saved-sidebar (2026-12-09:
  replacement targeted an object `oxfmt` had split), saved-request-drafts (2026-12-14: reflowed replacements, a
  mutation that broke the syntax ("no tests"), and a 3× run against the build the red script left mutated),
  follow-redirects (2026-12-14: a `-t` filter skipped the replay tests the mutation targeted, so the run passed).
  All were redone and failed as expected.
- **Promoted:** 2026-12-09; widened 2026-12-14 from "the mutation is in the file" to the run as a whole, after the
  saved-request-drafts and follow-redirects incidents.
- **Check:** each red run in `progress.md` that changed code by replacement is preceded by a count of the mutated text
  (for example `grep -c`), names the tests that ran and the assertion they failed on, and for e2e records the rebuild
  before the run and after the restore.

### Restore every stubbed operation in a finally, after its held answers have settled

- **Rule:** In an e2e scenario, each `stubOperation` is restored in a `finally` of the scenario that made it, after
  any answer it holds has been released and `settle(page)` has run. A stub that holds requests (a gate) releases the
  gate first.
- **Because:** A stub outlives its scenario unless restored: later scenarios in the file get its answers. A stub
  restored while one of its answers is still pending leaves that answer without a route; it fails with "Route is
  already handled" and the scenario reports the harness error in place of its assertion, so a red run reads as red
  for the wrong reason.
- **Incidents:** environment-pill (2026-12-09: a `setActiveEnvironment` stub in `environments.spec.ts` was never
  restored; every later choice in the file was answered "ok" and not stored; observation log entry of that date),
  saved-last-response-fixes (2026-12-12: scenario (r) restored a send stub while its request was held; the late
  answer failed with "Route is already handled", so the pre-fix red run and a guard red run failed on the harness,
  not the behaviour). Different mechanisms: a stub never restored, and a stub restored too early.
- **Promoted:** 2026-12-13, from the 2026-12-09 entry's candidate check, on the second incident.
- **Check:** In new or changed scenarios, every `stubOperation(...)` has a `restore()` in a `finally`, preceded by the
  release of any gate it waits on and by `settle(page)` (directly or through a helper that does both).

## Observation log

### 2026-11-02 — Commands run in the host shell do not see `.env` values

Two incidents of one class. (1) The scaffold's backup comment in `docker-compose.yml` runs
`mongodump -u "$MONGO_ROOT_USER" -p "$MONGO_ROOT_PASSWORD"` from the host. (2) The test-harness
plan's phase 2 check ran `mongosh -u "$MONGO_ROOT_USER"` from the host. Both expand to empty
strings and fail authentication. Plan review caught (2) by running it. The working form reads the
container's own variables: `docker compose exec -T mongo sh -c '… -u "$MONGO_INITDB_ROOT_USERNAME"
…'`. Not promoted to a standing rule: the bar is met, but the fact is already a line in `AGENTS.md`
("Not obvious from the code"), which agents load every turn. A second copy here would duplicate it.
Incident (1) is unfixed at the time of writing.
Source: `context/archive/test-harness/raw/review.md`, Lessons candidates; host code review #1.

### 2026-11-02 — Vitest 5.0.5 with Vite 8.3.5 hides errors thrown from a global-setup file

Any error thrown from a Vitest global-setup file is reported as `TypeError: code.charCodeAt is not
a function` (Vite `extractInlineSourceMap`), and the original message is lost. Reproduced with a
bare `throw new Error(...)`. Workaround: write the message to stderr before throwing
(`fail()` in `test-support/mongo-global-setup.ts`). Single incident; applies to any future global
setup until Vitest or Vite is upgraded. Recheck on upgrade, and remove the workaround and the
`AGENTS.md` line if fixed.
Source: `context/archive/test-harness/raw/progress.md`, Phase 2 drift.

### 2026-11-03 — undici 8.12.3 does not send the headers it is given unchanged

Two occurrences, one change (`send-and-record`), one module (`src/core/wire.ts`), one mechanism.
The plan assumed that headers passed explicitly to `undici.request` go out as given. They do not:
- a plan-review probe showed `Host` lowercased, `connection: keep-alive` added, and
  `content-length: 0` added to a bodiless `POST`
- phase 2 showed `connection: close` forced on `HEAD`

Both were caught only by sending through undici to the capture server. Not promoted: the two are
the same mechanism inside the same change, not two distinct incidents.

Promoted to a standing rule on 2026-11-06, after a distinct incident in `preview-replay-export`.
Source: `context/archive/send-and-record/raw/review.md` Lessons candidates; `raw/progress.md`
phase 2.

### 2026-11-04 — The record-versus-wire comparison was narrower than the record

T1.3 compared only the received path and query with the recorded URL's path and query. A URL with a
`#fragment` and query rows recorded `…/items#top?page=2` while `/items` was sent, and every T1.3 case
passed. Host code review found it. The comparison now checks the full recorded URL (origin plus
received path and query). One incident.

Generalises to every later T1.x comparison: bodies (slice 3) and multipart (slice 4) should compare
everything the record claims, not a projection of it. Distinct from the undici entry above: that
one was caught by the comparison; this one passed it.
Source: `context/archive/send-and-record/raw/review.md` Host code review #1.

### 2026-11-03 — A renderer re-fetch raced a write in the main process

The history list re-fetched the moment Send was pressed, before main had inserted the send
document, so the in-flight row never appeared. Fixed by re-fetching every 500 ms while a send is in
flight. Found by a scripted observation, not by a test. One incident. It would recur wherever the
renderer reads state that main writes asynchronously after an IPC call starts.
Source: `context/archive/send-and-record/raw/progress.md` phase 4 drift.

### 2026-11-06 — A spike's "holds" was narrower than the request shapes

`spike-curl-export.md` recorded that the curl command shape holds, from one URL and one set of header
values. Plan review then found that `?filter[a]=1` fails and `?a={1,2}` sends two requests without
`--globoff`, and that `-H 'Name: '` removes a header. Same family as the 2026-11-04 entry and through a
different mechanism: that one was a test comparing too little, this one a probe trying too few inputs. Not
promoted: a rule covering both reduces to "verify enough", which has no usable check. Recheck when slice 3
adds body comparisons and body shapes. A third case with a specific shared check would justify a rule.

Promoted to a standing rule on 2026-11-07 for spikes only, after `request-bodies-and-storage`. A list of what was not
tried is the check this entry lacked. The 2026-11-04 test comparison stays out of the rule.
Source: `context/archive/preview-replay-export/raw/review.md`, Lessons candidates.

### 2026-11-06 — A test named for a behaviour passed with that behaviour broken

`a replay sends the recorded list even when wire.ts would build another` still passed when replay was
rebuilt through `wire.ts`, because a rebuild keeps a typed `connection: close`. A mutation exposed it, and
the test was replaced with an old record holding a padded value. One incident.
Source: `context/archive/preview-replay-export/raw/progress.md` phase 2, cycle 4.

### 2026-11-06 — Presence checks passed for an element the user could not see

The call panel opened below the fold, and every scripted observation and e2e locator found it. The author
reported "when I click on history row nothing happens". A first viewport test with 8 rows also passed with
no fix, because Playwright centres the row it clicks; 30 rows were needed. Code review then found the same
problem for Replay and Edit (R5). One change, one mechanism. Not promoted: `AGENTS.md` and test-strategy
T2.9 already state the check, so a rule here would duplicate them.
Source: `context/archive/preview-replay-export/raw/review.md` F7, R5.

### 2026-11-07 — A rendered failure was attributed before it was measured

The 17 MiB e2e scenario failed its viewport check at page 11. The failure was blamed on text length, and a scroll
correction was added to `app.tsx`. Measuring the `<pre>` showed its width changing from 960 to 481, because DevTools had
docked. The correction was removed. One incident. The fix passed a first reading because it answered the wrong cause
with plausible code.
Source: `context/archive/request-bodies-and-storage/raw/progress.md`, phase 6.

### 2026-11-07 — DevTools docks during e2e and halves the page width

`src/main.ts` opens DevTools when the app is not packaged, which holds under `launchWithTestDatabase()`. Docking happens
some time after launch, so a position check on long text can fail depending on timing. `e2e/bodies.spec.ts` waits for
DevTools, closes it and waits for the page to fill the window. Other specs do not, and have not failed from it. One
incident. A second would make this a line for `AGENTS.md` through `lz-onboard`, or a step in `launchWithTestDatabase()`.
Source: `context/archive/request-bodies-and-storage/raw/progress.md`, phase 6.

### 2026-11-07 — Code review found what plans, tests and lz-review did not

Three changes. `send-and-record`: a URL with a `#fragment` recorded a request that was not sent, past every T1.3 case.
`preview-replay-export`: R1 to R8. `request-bodies-and-storage`: two passes, including a failed `finish()` leaving chunks,
and a paging defect all e2e scenarios missed. Recurring, and not promoted: `/code-review` ran on all three, so a rule
requiring it would have changed no outcome, and `lz-review` already names it. A pass after the last round of fixes did not
run on this change, and no defect is known from that. If one appears, that is the incident for a rule requiring a pass on
the final code. Whether it is a gate belongs to `test-strategy.md`. Fourth change, containerized-application
(2026-11-30): `/code-review` found 9 after two lz-review-relevant passes, 4 fixed. The fixes again had no pass on the final
code, and no defect is known from that. Fifth change, saved-request-folders (2026-11-30 to 2026-12-02): five passes,
and two of them found defects introduced by the previous round's fixes (R1/R2, T3). Promoted on 2026-12-02 as "Run
code review once more on the code that the last round of review fixes produced".
Source: `context/archive/request-bodies-and-storage/raw/review.md`, Code review findings.

### 2026-11-07 — A test helper's unbounded loop cost a red step

A `while` in a curl test helper never ended against unimplemented code, so the first run hung. The rerun used `timeout`,
which does not exist on macOS, and the code was then written, so phase 3's tests were not seen failing. Mutations stood in.
One incident. Different mechanism from the curl spike's hang in `preview-replay-export`, where `execFileSync` blocked the
event loop.
Source: `context/archive/request-bodies-and-storage/raw/progress.md`, phase 3.

### 2026-11-07 — `toMatchObject({ length })` also matched bytes

Two phase 4 tests expected a file reference by its `length`, and passed before the code existed, because a `Uint8Array` has
a `length` too. They now require a `fileId`. One incident. Same family as "A test named for a behaviour passed with that
behaviour broken" (2026-11-06), through a different mechanism. Not promoted: `lz-tdd`'s red step already states the check,
and this is how the case was found.
Source: `context/archive/request-bodies-and-storage/raw/progress.md`, phase 4.

### 2026-11-07 — undici's headers timer runs during the upload

The second code review found it, and a probe confirmed it: a 30 MiB `Uint8Array` at 1 MiB per second failed with
`UND_ERR_HEADERS_TIMEOUT` at 2.5 s against a 2 s limit. `spike-undici-bodies.md` sent 2 MiB and compared bytes and headers,
not timing. The standing undici rule covers what undici writes or refuses, so this is not an incident under it. One
incident of timing behaviour. Recheck when slice 4 sends file bodies, and when undici is upgraded.
Source: `context/archive/request-bodies-and-storage/raw/progress.md`, second code review follow-up.

### 2026-11-08 — A "clean console" observation listened to console messages only

Phase 2 of `editor-and-formatting` recorded "console errors and CSP lines at the end: []" from a `console` listener. Monaco
had thrown five "depends on UNKNOWN service" errors in that build as uncaught exceptions, which reach Playwright's
`pageerror` event, not `console`. They surfaced in phase 4, when `e2e/body-safety.spec.ts` recorded both. One incident.
Same family as "Presence checks passed for an element the user could not see" (2026-11-06), through a different
mechanism: the check observed less than its claim. A second would justify a rule that a claim of a clean console records
`console` errors and `pageerror` together, as `body-safety.spec.ts` now does.
Source: `context/archive/editor-and-formatting/raw/review.md` F3; `raw/progress.md` phase 4.

### 2026-11-23 — A plan's "no CSP violation" expectation was never asserted

`history-grouping`'s plan listed "no CSP violation" in the expected output of Phases 3 and 5. Neither new scenario called
`expectNoCspViolations`, and the ledger recorded the green suite under the production CSP as if it covered the
expectation. Its review caught it (F1, merged open). Only `smoke.spec.ts` and `body-safety.spec.ts` assert on the violations
`launchWithTestDatabase` records. One incident of a claim with no check behind it. `environment-aware-history`'s new spec also
has no CSP assertion, but its plan claimed none, so it is not a second incident of this class. Same family as the
2026-11-08 entry and "Presence checks passed for an element the user could not see" (2026-11-06), through a third
mechanism: there, the check observed less than its claim; here, nothing observed it. A second plan whose CSP expectation
goes unasserted would justify a rule that each "no CSP violation" in a plan's verification maps to an
`expectNoCspViolations` call in the named spec.
Source: `context/changes/history-grouping/review.md` F1; `context/archive/environment-aware-history/raw/review.md`,
Lessons candidates.

### 2026-11-23 — Counting History rows while History refetches after a select change

Promoted to the standing rule "Read History in a scenario only when the scenario controls what History lists"
(2026-12-06), with request-header-bar as the second incident.

After `environment-aware-history`, every change of the Environment select refetches History. Two existing scenarios
read `history.count()` straight after a select change: `environments.spec.ts`, the deletion scenario and the B1
scenario. They counted the old list or the new one depending on timing, and failed only in the full suite. They were
fixed by waiting for the count the server lists (`callOperation(listCalls)`) or by counting the environment's own calls.
One incident. Related to the 2026-11-03 entry (renderer re-fetch raced a write), through a different mechanism: a test
read UI state mid-refetch, not app code reading before a write. It would recur wherever a spec counts rows after an
action that refetches the list.
Source: `context/archive/environment-aware-history/raw/progress.md`, Phase 5 drift (defect, A2).

### 2026-11-24 — An empty-string option joined to the same key as an empty selection

`history-status-filter` used `''` for "No response", following `history-search`'s convention that `''` in a list means
"none". The selection's comparable key was `statuses.join(',')`, as the plan review suggested. `['']` and `[]` then gave
the same key, so Clearing a No-response-only selection refetched nothing, and the No-response list stayed as current.
The e2e Clear scenario caught it, and the key became JSON (`statusKeyOf`). One incident. It recurs wherever a list
that can hold `''` is joined into a cache key, an effect dependency or an answer guard.
Source: `context/archive/history-status-filter/raw/progress.md`, Phase 3 drift (defect).

### 2026-11-24 — test-strategy rows left at "gap" after coverage was added

T2.3 ("a history filter or search returns the wrong set of calls") still reads "gap". `history-search`,
`environment-aware-history` and `history-status-filter` each added integration coverage for it, and none updated the row.
No defect followed. Plans and reviews that read the row see coverage missing that exists. Not a rule: the remedy is a
`/lz-test-strategy` revision naming all three, and a change that adds coverage for a tier can note it in its review.
Source: `context/archive/history-status-filter/raw/review.md` F4.
Promoted to a standing rule 2026-11-30 after the second incident in containerized-application.

### 2026-11-30 — Compose checks `${VAR:?}` guards for every service and every command

containerized-application added `DP_TOKEN: ${DP_TOKEN:?…}` to the `app` service. Compose 2.39.2 interpolates the whole
file for every command, including `docker compose up -d mongo`, `exec mongo` and `ps`, and including services whose
profile is off. A `.env` without `DP_TOKEN` stopped the Mongo-only commands the integration tests depend on. Fixed with
`${DP_TOKEN:-}` and plan revision 2. First occurrence. It may generalise to any required variable added to
`docker-compose.yml`.
Source: `context/archive/containerized-application/raw/progress.md` Phase 3 (defect drift); `review.md` Lessons candidates.

### 2026-11-30 — A secret was checked by length alone, then carried in a URL and a cookie

`DP_TOKEN` was accepted at 32+ characters of any kind. It travels in `?token=`, where `+` decodes to a space, and in
Set-Cookie, where `;` or a space ends the value and non-ASCII throws. A token from `openssl rand -base64 32` would have
locked the user out with a 403 and no message. `/code-review` found it, not the plan, the plan review or lz-review.
Fixed by allowing only `A-Z a-z 0-9 _ -`, with five refusals shown red. First occurrence. It may generalise to any
configured value the server places in a URL, a header or a cookie.
Source: `context/archive/containerized-application/raw/progress.md` Phase 2 (code-review fixes); `review.md` F3/F5.

### 2026-12-01 — A `<select>` whose value matches no option shows its first option

saved-request-folders, review F2: the test asserted that the Folder select reads "No folder" after its folder was
deleted. With the reset removed, the state held the id of the gone folder, no option matched, and the browser showed the
first option, "No folder", so the assertion passed. The standing rule "Show each test red with the behaviour it
protects removed" caught it. The test was changed to assert what the next Save does. First occurrence of this
mechanism. It may generalise to any assertion on a `<select>`'s shown value when the state can hold a value that is not
offered.
Source: `context/archive/saved-request-folders/raw/progress.md` (F2 fix); `review.md` Lessons candidates.

### 2026-11-30 — A first red that stopped at "not a function" stood in for every case of a test-first phase

saved-request-folders phases 1 and 2 (lz-tdd): the first run failed because the store methods did not exist yet, and
that run was recorded as the red step for all cases. The standing rule excludes such runs. Separate mutation runs were
needed for the rules the plan named; the folder-name rules it did not name got none until review F1. First occurrence
of this form. It may sharpen the standing rule's Check for test-first phases: list which tests got a behaviour-level red
and which only failed because the code did not exist.
Source: `context/archive/saved-request-folders/raw/review.md` F1; `progress.md` phases 1 and 2.

### 2026-12-01 — Full e2e runs failed under a load average of about 11

saved-request-folders: two full `npm run test:e2e` runs failed, each in a different spec outside the change, with run
times of 6 to 7 minutes against the usual 1.6 to 1.7. Both specs passed alone, and a third full run passed. First
recorded occurrence. It may generalise to any e2e run on a loaded machine: record the load average with the run, and
re-run a failure outside the change alone before treating it as a defect.
Source: `context/archive/saved-request-folders/raw/progress.md`, phase 4 verification.

### 2026-12-04 — A test helper changed the text it typed into the code editor

body-code-editor: `fillBody` typed multi-line text with `keyboard.insertText`, and Monaco auto-indented the lines
and auto-closed brackets, so the editor held different text from what the test asked for. Every spec passed because
none typed a multi-line body. Fixed by pasting text that has line breaks and by checking, inside the helper, that the
editor shows the text asked for. First occurrence of a helper that alters its input. Related to the 2026-11-06 entry
"A test named for a behaviour passed with that behaviour broken", but the mechanism differs: there the test data did
not tell the two behaviours apart; here the helper changed the data. A second helper that enters input into an
editor or field without checking what arrived would justify a rule: a helper that enters input checks the input as
shown.
Source: `context/archive/body-code-editor/raw/progress.md` phase 5; `review.md`, Lessons candidates.

### 2026-12-04 — No sanctioned way to run e2e checks against the dev server

body-code-editor: a check that needed React StrictMode (development only) ran `npm run dev` by hand with
`DP_MONGO_DB=dp_test_a8_devcheck` and a throwaway spec, because `launchWithTestDatabase()` starts only the built
server. The purpose of the AGENTS.md rule held: a `dp_test_*` database, the history database untouched, and the
database dropped by the next integration run. First occurrence. A second dev-mode check would justify a launcher
option for the dev server rather than a rule.
Source: `context/archive/body-code-editor/raw/review.md` F5; `progress.md` phase 3, "Dev-mode check (A8)".

### 2026-12-06 — `getByLabel` matched a button whose label contained the word

request-header-bar, phase 1: the curl button got `aria-label="Copy as curl"`, and 9 scenarios failed with
`getByLabel('URL') resolved to 2 elements`: `getByLabel` matches a substring, case-insensitive, of any accessible
label, and "curl" contains "url". Fixed by naming the button through its content (visible "curl", `sr-only`
"Copy as "). First occurrence. A second would justify a rule on labels that contain another control's label, or on
using `exact: true` for short labels such as "URL".
Source: `context/changes/request-header-bar/progress.md` phase 1 (lz-build); `review.md`, Lessons candidates.

### 2026-12-08 — `diff-vs-plan.sh` reads the first section of a routed phase

body-code-editor (F6), containerized-application and request-editors (F3): the lz-review script reports a phase as
`in-progress` when the phase was routed between executors, because it reads the first `**Status:**` of the phase;
the progress schema makes the last section authoritative. Each review read the ledger and recorded it as no drift.
Not a rule for this repository: the defect is in the toolkit's script, outside the repo, and the fix belongs there.
Source: `context/archive/request-editors/raw/review.md` F3, Lessons candidates.

### 2026-12-09 — A restyle of a shared class reached a component outside the change

response-panel (lz-review F1): phase 5 rewrote `.strip-toggle` as the responses strip's switch. The History sidebar's
"Split by auth" button (`app.tsx`, slice 7, named in plan.md's Out of scope) uses the same class, and lost its border
and pressed tint. The plan named the button as out of scope but not that it shares the class; the ledger did not
record it. Found by reading the CSS diff in review; fixed by scoping the new rules to `.responses-strip`. First
occurrence. A second would justify a rule such as: before restyling a class, `grep` its uses in `src/renderer/`, and
scope the new rules to the in-scope container when any use is outside the change.
Source: `context/archive/response-panel/raw/review.md` F1; `raw/progress.md`, "Review fixes — review.md F1".

### 2026-12-09 — `curl.int.test.ts` "a command at the limit sends" times out on this machine

response-panel: the test took about 7 s against Vitest's 5 s default in two full integration runs and on `main`
(`aa9354d`), then passed in a third run; it passed on 2026-12-08. `/usr/bin/curl` reports `x86_64-apple-darwin26.0`.
No source change caused it. A timeout raise or a look at the curl install is the author's call. A second slow
timing-bound test would point at the machine rather than the test.
Source: `context/archive/response-panel/raw/progress.md`, "Code review fixes — pass 1" and "pass 3".

### 2026-12-09 — A stub that answers with its own ids can hide a check that compares ids

`open-call-failures.spec.ts` stubbed get-call with `_id` set to a URL, not the id the app asked for. The app's
`opened.send._id === sendId` check in `deleteLater` then never matched a History row, and the red run for "deleting
the call shown before keeps the call view on the next one" passed with the fix removed. The stub now answers with the
id asked for. Single incident; a candidate rule would be "a stub returns the identifiers the caller asked for",
checkable in review. Promote on a second incident.
Source: `context/archive/call-record/raw/progress.md`, code review fixes pass 3.

### 2026-12-09 — Full e2e runs fail at random under heavy machine load

During `call-record`, Spotlight indexing and a VPN helper held about 300% CPU (load average 10–23). Three full e2e
runs took 26, 51 and 7.1 minutes and failed 3, 4 and 1 different tests (timeouts, a closed page, "Database not
running"); every failing file passed alone, and the suite passed in 2.0 minutes once the load dropped. Related to the
`curl.int.test.ts` timeout entry above (same machine, same day): both are environment, not code. Not a rule: the
response is to check `uptime` and rerun the failing files alone before debugging, and to record both in the ledger.
Source: `context/archive/call-record/raw/progress.md`, "Full e2e after pass 2's fixes". Recurred 2026-12-14 in
`saved-request-drafts` and `follow-redirects` (Spotlight, Docker Desktop; load average up to 48): a full run took
3.3 h with 18 failures, MongoDB was reported "not running" mid-run, each failing file passed alone, and the suite
passed in 3.4 min at normal load. Still environment, still not a rule.

### 2026-12-09 — A stub left in place changed every later scenario in its file

`environments.spec.ts` "a held choice …" stubbed `setActiveEnvironment` with an answer that never called the real
operation and never restored it. Every later choice in the file was answered "ok" and not stored; no scenario read
the stored choice until `environment-pill` added one, which failed only under `--repeat-each`. Related to the
`call-record` entry above (a stub answering with its own ids), but a different mechanism: that stub was wrong for
its own scenario, this one leaked into others. Two findings, not one rule yet. A candidate check for this one: every
`stubOperation` is restored (after `settle`) before its scenario ends. Promoted 2026-12-13 to the standing rule
"Restore every stubbed operation in a finally, after its held answers have settled" (second incident:
saved-last-response-fixes).
Source: `context/archive/environment-pill/raw/progress.md`, Phase 2.

### 2026-12-12 — A viewport check passed with its guard removed because nothing scrolled

`saved-last-response` scenario (a) asserted the URL stays in view after an open loads a response. With the
scroll guard removed it still passed: at 1100×800 the response panel of a short form ended at about 704 px, so
`scrollIntoView({ block: 'nearest' })` moved nothing. The scenario was rerun in a 1100×500 window, where removing the
guard puts the URL out of view. Same class as the 2026-11-06 entry above (8 History rows passed without the fix; 30
were needed): a viewport fixture too small to produce the out-of-view condition. Two incidents, but not promoted:
standing rule "Show each test red with the behaviour it protects removed" caught both, so a separate rule would
restate it. If a third incident is not caught by a red run, promote a rule that sizes the fixture to the failure.
Source: `context/archive/saved-last-response/raw/progress.md`, Phase 2 red runs.

### 2026-12-13 — A failing repeat run could not be diagnosed because its output was filtered

`saved-last-response-fixes` Phase 4: the first `--repeat-each=3` run of `e2e/saved-last-response.spec.ts` reported 3
`toContainText` failures. The command piped the runner's output through `grep` for pass/fail lines, so which scenario
failed, and why, was lost; 165 later scenario runs passed and the failure stayed unexplained (accepted by the author).
From Phase 5 on, repeat runs wrote the full output to a file first. One incident. A candidate check: repeat and
full-suite runs recorded in `progress.md` keep the runner's full output in a file the entry names.
Source: `context/archive/saved-last-response-fixes/raw/progress.md`, Phase 4 verification.

### 2026-12-14 — The keyboard scenario in `environments.spec.ts` fails intermittently on `main`

During `saved-request-drafts` the keyboard scenario of `e2e/environments.spec.ts` failed in some full runs and passed
alone, and it failed the same way on unchanged `main`, so it was recorded as pre-existing and not fixed. One
incident; cause not diagnosed. If it fails again, diagnose it with `/lz-debug` before rerunning.
Source: `context/archive/saved-request-drafts/record.md`, section 5.

### 2026-12-18 — Playwright recorded none of the requests a sandboxed srcdoc frame made

`html-response-preview` Phase 4 planned to assert the preview frame's one request to the app's server (`GET /x`) with
`page.on('request')`. The request was made and refused (the console showed a 403 at `/x`), but `page.on('request')`,
`context.on('request')` and the page's CDP `Network` domain reported nothing: in Google Chrome under @playwright/test
1.64.1 the `<iframe sandbox="">` `srcdoc` frame runs out of process (it has its own CDP session). The plan was revised
to observe through the console (revision 3). One incident. Same family as the 2026-11-08 and 2026-11-23 entries (a check
that observes less than its claim), through a fourth mechanism; the expected positive observation never arrived, so
the gap showed on the first run. Not promoted: no second incident of this mechanism, and the family is caught by
"Show each test red". If a second e2e check relies on Playwright's request events for traffic from a sandboxed or
cross-origin frame, promote a rule to confirm the route reports that frame's traffic before a plan relies on it.
Source: `context/archive/html-response-preview/raw/progress.md`, Phase 4 blocked entry; `raw/plan.md`, Revision 3.

### 2026-12-18 — `frame.url()` did not change when the frame was navigated to an error page

In `html-response-preview` Phase 4 red run 2 (the `<base target="_blank">` prefix removed), a link click navigated the
preview frame to a page the CSP refused; the frame showed an error page, but `frame.url()` still read `about:srcdoc`
and the planned assertion passed. The run hung at the next step until a visible-content assertion (the preview still
shows the body's link text) was added; that assertion failed as intended. One incident. Caught by the standing rule
"Show each test red", which is why it is not promoted: the red run found the blind check. Same family as the entry
above and the 2026-11-06 presence-check entry.
Source: `context/archive/html-response-preview/raw/progress.md`, Phase 4 done entry, red run 2.

### 2026-12-18 — A T2.9 viewport check failed 2 in 21 runs because the result landed at a varying height

`html-response-preview`'s Code / Preview viewport scenario (`e2e/bodies.spec.ts`) failed with `viewport ratio 0.856`
in 2 of 21 full-file runs. A position probe showed every element above the body at the same height, and the body box
starting at 452 px in passing runs and 498 px in failing ones (800 px viewport), before any switch. Cause of the 46 px
not identified. The scenario now scrolls the body into view and asserts it before the first switch. The JSON T2.9
scenario (`bodies.spec.ts:194`) asserts at ratio 0.9 without that step; no failure of it is recorded. One incident.
Different from the 2026-12-12 viewport entry (a fixture too small to fail): here the start position varies. If another
viewport scenario fails intermittently on its first assertion, diagnose the varying start with `/lz-debug` and promote
a rule to establish the starting position before asserting what an action keeps in view.
Source: `context/archive/html-response-preview/raw/progress.md`, Phase 3 entry, "Flake found and fixed".

### 2026-12-18 — The e2e CSP violation recorder carried one test's expected violation into the next

`recordCspViolations` (`e2e/support.ts:177`) keeps violations on the page's window, and `e2e/body-safety.spec.ts`
runs its tests on one page created in `beforeAll`. In `fix-preview-review-nits` Phase 3 the remote `target="_self"`
link's expected `frame-src` violation stayed in the list and failed `expectNoCspViolations` in the next test. Fixed by
asserting the violation exactly, then clearing `__cspViolations` in the same test. One incident, found on the first run.
Same family as the standing rule "Restore every stubbed operation in a finally…" (harness state outliving its
scenario), but a different mechanism: a recorder, not a stub. If a second page-level recorder or listener leaks into
later tests, widen that rule to every piece of harness state a scenario changes on a shared page.
Source: `context/archive/fix-preview-review-nits/raw/progress.md`, Phase 3 entry, Drift.
