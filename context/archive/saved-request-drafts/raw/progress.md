---
change_id: saved-request-drafts
produced-by: lz-tdd
plan: plan.md
updated: 2026-12-13
---

# Progress: Keep unsaved edits of each saved request across switching and reloads

## Phase 1 — The server stores, returns and removes a saved request's draft, and keeps which saved request is open

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

**Changed**
- `src/core/saved-request-store.ts` — `savedRequestDrafts` collection (`_id` = the saved request's id; body stored by
  `storedRequest`, read by `loadedBody`); `saveDraft` (false for an unknown request), `getDraft`, `deleteDraft`;
  `update`, `delete` and `deleteFolder` remove drafts; `getOpen`/`setOpen` in `settings` (`open-saved-request`),
  `getOpen` null for a deleted request.
- `src/core/call-store.ts` — `sweepOrphanBodies` counts draft bodies as referenced.
- `src/shared/ipc-contract.ts`, `src/server/ipc.ts`, `src/renderer/api.ts` — `saveSavedRequestDraft`,
  `deleteSavedRequestDraft`, `getOpenSavedRequest`, `setOpenSavedRequest`; `getSavedRequest` answers with `draft`.
- Tests: `saved-request-store.int.test.ts` `describe('drafts')` (5); `call-store.int.test.ts` sweep keeps a draft's
  stored body; `ipc.int.test.ts` one operation test; `http.int.test.ts` all-operations entries.

**Red runs**

Store tests written first: 5 failed with `s.getDraft is not a function` / `s.saveDraft is not a function`; the sweep
test with `savedStore.saveDraft is not a function`. The operation test was written after the handlers; it was shown
red with each handler guard broken. Guards removed (counted first):

```
--- Save over keeps draft               count=1   × deleteDraft, Save over …, deleting its folder remove the draft
--- delete keeps draft                  count=1   × (same)
--- folder delete keeps drafts          count=1   × (same)
--- unknown request accepted            count=1   × a draft for an unknown saved request is refused …
--- open of a deleted request kept      count=1   × the open saved request is kept, and reads as none …
--- sweep ignores drafts                count=1   × keeps a saved request's stored text body and file part
--- open without its draft (ipc)        count=1   × a saved request draft is kept, returned …
--- refusal of an unknown request (ipc) count=1   × (same)
--- open setting not stored (ipc)       count=1   × (same)
```

**Verification**

```
$ npm run test:integration
      Tests  467 passed (467)
$ npm run typecheck
(no errors)
```

PASS

**Drift:** defect (plan) — `sweepOrphanBodies` deletes bucket files no document refers to, and the plan did not name
it: a draft body over 1 MiB would have been swept after an hour. Fixed here (`call-store.ts`), with a test.
decision — the store keeps `get` unchanged and adds `getDraft`; the operation joins them (`withDraft`), so existing
`get` callers and tests are untouched.

## Phase 2 — Switching away from an edited saved request and back restores the edits; Save, Discard and typing back remove the draft

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

**Changed**
- `src/renderer/app.tsx` — `unsavedParts` computed once (the save bar and the draft effect read it). A draft effect
  schedules a write 400 ms after the last change while the form is linked and something is unsaved, or a delete when
  nothing is unsaved and this tab knows a draft exists (`draftKept`). Writes run one after another (`draftWrites`,
  `queueDraft`); `flushDraft` sends a pending one at once. `openSaved` awaits the flush before reading (so reopening
  the same request reads the latest draft) and loads `savedRequest.draft` into form, name and folder; `newForm`,
  `openTemplate` and `editCall` flush first; `saveForm` awaits the flush before saving; Save as new deletes the
  original's draft. `discardDraft` puts the baseline back in the form; the effect then deletes the draft.
- `src/renderer/request/save-bar.tsx` — "Discard changes" (icon button with that accessible name) beside "Unsaved
  changes".
- `e2e/saved-request-drafts.spec.ts` — (a)–(e).

**Red runs**

Before the code: (a) the URL read back unedited (line 89); (c) no "Discard changes" button; (d) "Unsaved changes" not
shown after switching back (line 135); (e) no draft write happened (`writes` 0). (b) passed: before drafts nothing is
kept, so Save then switch shows nothing unsaved either way; its guard is the Save-over draft removal shown red in
Phase 1. Guards removed (red.py, counted first):

```
=== draft not loaded on open → (a)            count=1   URL "…/draft-a" where "…/draft-a-edited" (line 89)
=== no flush before an open → (a)             count=1   same (line 89)
=== nothing-unsaved delete removed → (d)      count=1   URL "…/typed-back-edited" where "…/typed-back" (line 141)
=== nothing-unsaved delete removed → (c)      count=1   URL "…/discard-me-edited" where "…/discard-me" (line 127)
=== Save does not wait for the chain → (e)    count=1   draft "…/held-draft-first" left on the server (line 204)
```

Invalid first reds, redone: (e) passed with Save's wait removed, twice. First, a second write equal to the saved
content masked the stale one; then, switching away let the effect delete the stale draft before the reopen. Measured
(a run printing the stored draft): the stale draft "…/held-draft-first" was on the server after the save. (e) now
checks the stored draft and reloads (Phase 3). (c) passed with Discard's own delete removed, because the effect deletes
a known draft once nothing is unsaved; that explicit delete was removed, and (c) now opens away and back before Discard
so the draft is on the server.

**Drift:** decision — Discard relies on the "nothing unsaved" delete rather than its own (one path). decision —
"Discard changes" is an icon button: as text it pushed Save out of view in a narrow window
(`request-header.spec.ts:620`, failed in the full run).

## Phase 3 — A reload opens the saved request that was open, with its draft

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

**Changed**
- `src/renderer/app.tsx` — `openSaved` and a Save that links the form set the open setting; New, a template open and
  an Edit set it to null. Once the status is first `up`, `getOpenSavedRequest` opens it if the form has not been
  replaced since the page loaded (`formIdentity.current === 0`).
- `e2e/saved-request-drafts.spec.ts` — (f), (g), (h); (e) reloads; `reload()` waits for the startup reopen
  (`settle`) unless told not to.
- `e2e/multipart.spec.ts` — "a file read that finishes after a saved request with as many parts was opened is dropped"
  starts the read in a New form: editing the saved request itself now leaves a draft that comes back on reopen.

**Red runs**

```
=== reopen ignores a click → (h)                  count=1   "Startup open" where "Clicked first" (line 262)
=== startup reopen removed → (f)                  count=1   link "Reload me" not found (line 224)
=== Save does not record the open request → (f)   count=1   same (line 224)
=== New keeps the open setting → (g)              count=1   saved-request-link count 1 where 0 (line 237)
```

Invalid first reds, redone: (g) first passed without New's reset; it read the form before the startup reopen
answered. `reload()` now settles first. (h) then hung on its own held answer through that settle; it reloads without
waiting. The plan's guard (identity captured when the status is up) failed (h) with the fix in place: the click came
before the status turned up. The guard is now "not replaced since load".

**Drift:** decision — the startup guard is `formIdentity === 0`, not an identity captured at the status change
(plan). decision — edits made in the last 400 ms before a reload can be lost: a write that outlives the page needs
`fetch` `keepalive` (64 KB cap) and a separate client path; not built. decision — a Save that links the form records
it as open (the plan named only opens).

**Verification (Phases 2 and 3, one spec)**

```
$ npx playwright test e2e/saved-request-drafts.spec.ts --repeat-each=3   (full output: scratchpad rep-drafts3.txt)
  24 passed (17.5s)
$ npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e
(typecheck: no errors) · Finished … 151 files
      Tests  566 passed (566)
      Tests  467 passed (467)
  220 passed (3.3m)                                 (load average 3–8)
```

An earlier full run under load average 26–48 (Spotlight indexing, Docker Desktop) took 3.3 h and failed 18 tests
with timeouts and closed pages; a 3× run of this spec then failed 2 of 24. Each failing file was rerun alone
(lessons, 2026-12-09): all passed, and the full run above passed once the load dropped. `environments.spec.ts`
"the environment menu is driven by keyboard" also fails intermittently on `main` (2 of 3 runs, before this change):
pre-existing, recorded here, not fixed.

PASS — 8 scenarios × 3 clean; full gates clean.

## Phase 4 — /code-review fixes (review.md F1)

- **Executor:** lz-tdd (store, server) and lz-e2e (renderer)
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

Not in `plan.md`: added after `/code-review` (10 findings; 8 fixed, 1 kept as recorded, 1 nit fixed).

**Changed**
- `src/core/saved-request-store.ts` — `getDraft` drops a folder choice whose folder is gone.
- `src/server/ipc.ts` — an unreadable draft opens its saved request as stored (`draft: null`).
- `src/core/call-store.ts` — `sweepOrphanBodies` first deletes drafts whose saved request is gone, so their body
  files are swept.
- `src/renderer/app.tsx` — `saveForm` guards with `savingNow` and reads the form and identity before waiting for the
  draft chain; a draft is known as kept from the moment its write is scheduled (Discard and typing back delete it
  after it lands); the open setting is written through the draft chain (`recordOpen`), in order; the startup reopen
  also requires `latestSavedOpen === 0` (no typing, open or send since load); `queueDraft` lost its unused parameter.
- Tests: store (folder gone), operation (unreadable draft), sweep (orphan draft); e2e (i) Discard while a write is on
  its way, (j) typing before the startup answer.

**Red runs**

Written first, each red before its code: folder gone (`toEqual` with folderId still there), unreadable draft
(`ok: false`), orphan draft (count 1), (i) draft "…-edited" left (line 294), (j) link count 1 (line 324). Guards removed
(counted first):

```
--- getDraft keeps a gone folder            count=1   × a draft whose folder was deleted …
--- draft errors fail the open              count=1   × a saved request opens without its draft …
--- sweep keeps orphan drafts               count=1   × drops drafts of saved requests that are gone …
=== kept only after the write lands → (i)   count=1   draft "…/discard-in-flight-edited" left (line 294)
=== startup guard ignores typing → (j)      count=1   URL "…/startup-typed" where "…/typed-at-startup" (line 323)
```

No scenario: the double-click guard, the identity read before the wait, the ordered open-setting writes.

**Verification**

```
$ npm run build && npx playwright test e2e/saved-request-drafts.spec.ts --repeat-each=3
  30 passed (23.0s)
$ npm run typecheck · npm run test:unit · npm run test:integration
(no errors) · Tests 566 passed · Tests 470 passed
$ npm run test:e2e
  5 failed, 217 passed (23.9m)   — closed pages and timeouts while the load spiked
$ npx playwright test e2e/{saved-last-response,delete,bodies,multipart}.spec.ts   (each alone)
  27 passed · 5 passed · 10 passed · 12 passed
```

A first 3× run reported (j) failing 3 of 3: it ran against the build `red.py` left with the last mutation (`red.py`
restores the source, not the build). Rerun after `npm run build`: 30 passed. The full run's five failures (three
"Target page … closed", two deletes not completed within 15 s) were rerun alone and passed.

PASS

## Phase 5 — second /code-review fixes (review.md F3)

- **Executor:** lz-tdd (store) and lz-build (renderer fixes without scenarios)
- **Status:** done
- **Started:** 2026-12-13
- **Finished:** 2026-12-13

**Changed**
- `src/core/saved-request-store.ts` — a rewritten, deleted or saved-over draft removes the body files the old draft
  stored (`dropDraft`, `draftFiles`, `removeFiles`); a large body is no longer kept once per pause in typing.
- `src/core/call-store.ts` — the sweep deletes orphan drafts older than its cutoff only.
- `src/renderer/app.tsx` — Save as new deletes the original's draft whatever the form shows when the answer arrives;
  Discard ends a pending open or Edit; an open refreshes the folder list for a draft's folder too.
- `src/core/saved-request-store.int.test.ts` — "a draft's stored body is removed when the draft is rewritten or
  deleted".

**Red runs**

The new test failed first (`expected 2 to be 1`). Guards removed: drop keeps files → ×; rewrite keeps old files → ×.
Two first mutations matched nothing after the formatter reflowed the lines (count 0), and a second pair broke the
file's syntax ("no tests"); both were redone with valid mutations (rule 9). The renderer fixes have no scenario.

**Verification**

```
$ npm run typecheck · lint · test:unit · test:integration
(no errors) · Finished … 151 files · Tests 566 passed · Tests 471 passed
$ npm run build && npx playwright test e2e/saved-request-drafts.spec.ts --repeat-each=3
  30 passed (23.5s)
$ npm run test:e2e
  222 passed (3.4m)
```

PASS

**Drift:** decision — Phases 4 and 5 added after two `/code-review` passes. decision — no third pass: the second pass
found three important issues, all fixed here with tests where observable; the remaining items are accepted (F3).
