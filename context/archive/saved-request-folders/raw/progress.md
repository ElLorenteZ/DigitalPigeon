---
change_id: saved-request-folders
produced-by: lz-tdd
plan: plan.md
updated: 2026-11-30
---

# Progress: Folders for saved requests, and History filtered by folder

## Phase 1 — a folder can be created and a saved request filed into it

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `src/core/saved-request-store.ts`:
  - `savedRequestFolders` collection (`FolderDocSchema`: `_id`, `schemaVersion: 1`, `name`, `createdAt`).
  - `listFolders()`, sorted by name.
  - `createFolder(name)`: trimmed; blank refused; a name equal to an existing one, ignoring case (`localeCompare`, sensitivity `accent`), refused.
  - `SavedRequestDocSchema` gains optional `folderId`.
  - `create` and `update` take `folderId`. An id files the request there, after checking that the folder exists; an unknown id throws `InvalidSavedRequestError` before anything is written. `null` unsets the folder. On `update`, an absent `folderId` keeps it.
  - `list` returns `folderId`, or `null` when the field is absent or the folder is gone.
  - Header comment cites ADR 0004.
- `src/shared/ipc-contract.ts`:
  - `SavedRequestListing.folderId` (nullable).
  - `SavedRequestFolderSchema`.
  - `ListSavedRequestsResult.folders`.
  - `SaveSavedRequestInput.folderId` (nullable, optional).
  - Channel `createSavedRequestFolder`, and its entry in `PigeonApi`.
- `src/server/ipc.ts`: `listSavedRequests` also returns `folders`. New `createSavedRequestFolder` handler: name as a string of at most 256 characters, store errors returned as `{ ok: false, message }` through `withSaved`.
- `src/renderer/api.ts`: `createSavedRequestFolder`.
- `src/renderer/app.tsx`:
  - State `folders`, `formFolderId` and `folderError`. `refreshSaved` stores the folders and resets `formFolderId` to `null` when its folder is no longer listed.
  - `openSaved` takes the request's folder from the loaded listing.
  - New, Edit of a call and opening a template set `formFolderId` to `null`.
  - `saveForm` always sends `folderId` (an id or `null`). On failure it shows the message and reloads the list.
  - `SavedRequestBar` has a "Folder" select ("No folder" first).
  - `SavedRequestList`:
    - An "Add folder" form with "New folder name" and a `folder-error` alert.
    - Groups as `section[aria-label=<folder name>][data-testid=saved-folder]` with an `h3`, folders by name, then "No folder".
    - Headings appear only once a folder exists. "No folder" is hidden when it is empty and folders exist.
- `src/index.css`: `.new-folder`, `.saved-folder h3`.
- `src/core/saved-request-store.int.test.ts`:
  - The existing list expectation gains `folderId: null`.
  - New `describe('folders')` with 9 cases: create and list by name; blank name; duplicate name ignoring case; created in a folder; move and unfile with `null`; update without `folderId` keeps it; unknown folder refused on create and on update with nothing changed; dangling folder reads as none; T2.2 a stored v1 document without `folderId` opens.
- `e2e/saved-requests.spec.ts`: new scenario. Create a folder, save into it, see it listed under the folder, reopen it and the select shows the folder, a duplicate name (upper case) is refused, and after a reload it is still under the folder.
- `src/server/http.int.test.ts`: "every operation in the contract answers through HTTP" lists `createSavedRequestFolder`.

**Verification**

```
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (tests first, before the store code)
     × by name, with each entry's method and URL; names may repeat (plan revision 2, W2)
     × a folder is created with a trimmed name and listed by name … (8 more)
AssertionError: expected [ { …(4) }, … ] to deeply equal [ { …(5) }, … ]
TypeError: store(...).createFolder is not a function   (7 cases)
AssertionError: promise resolved "{ …(2) }" instead of rejecting   (unknown folder)
      Tests  10 failed | 15 passed (25)
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (after)
      Tests  25 passed (25)

Red runs (standing rule), each restored afterwards:
$ (list returns `doc.folderId ?? null`, trusting the stored id)
     × a request whose folder no longer exists is listed in no folder
AssertionError: expected 'b5b92657-…' to be null
      Tests  1 failed | 24 passed (25)
$ (update treats an absent folderId as null)
     × update without a folderId keeps the folder
AssertionError: expected null to be '9528c3d0-…' // Object.is equality
      Tests  1 failed | 24 passed (25)
$ npm run test:e2e -- e2e/saved-requests.spec.ts -g "create a folder"   (`folderId: formFolderId` removed from saveForm)
  ✘  1 … create a folder, save a request into it, it is listed under the folder, and reopening it shows the folder
    Error: expect(locator).toHaveText(expected) failed   - Expected - 3  + Received + 1
  1 failed

$ npm run test:e2e -- e2e/saved-requests.spec.ts      (restored)
  10 passed (8.0s)
$ npm run typecheck && npm run lint
typecheck exit 0
All matched files use the correct format.
$ npm run test:unit
      Tests  437 passed (437)
$ npm run test:integration
      Tests  424 passed (424)      (after adding createSavedRequestFolder to http.int.test.ts; before it: 1 failed, the contract-coverage test)
$ npm run test:e2e
  113 passed (1.6m)
```

PASS: a request saved with a folder chosen is listed under that folder, also after a reload. Existing saved requests read with `folderId: null` (T2.2 case). All three planned red runs failed at their assertions. Seven of the first red failures stopped at "createFolder is not a function" and do not count as behaviour reds. The two store mutations above are the behaviour reds for those rules.

**Drift:** decision — three files the plan did not list for phase 1 changed:
- `src/server/http.int.test.ts`: its contract-coverage test fails for any channel it does not call.
- `src/index.css`: the heading and add-folder styles.
- `src/renderer/api.ts`: the renderer's channel table.

The UI choices the plan left open:
- Folder headings appear only once a folder exists, so an install without folders looks as before.
- "No folder" is hidden while empty.
- Folders are added from an inline "New folder" field above the list.
- The e2e scenario also checks the duplicate-name refusal at the UI. The plan put that rule in the store only.

## Phase 2 — rename and delete a folder

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `src/core/saved-request-store.ts`:
  - `renameFolder(id, name)`: same name rules as create; its own name in another case is allowed; returns false for an unknown id.
  - `deleteFolder(id)`: returns `{ deleted: false, savedRequests: 0 }` for an unknown id. Otherwise it runs `deleteMany({ folderId: id })` on saved requests, then deletes the folder, and returns `{ deleted, savedRequests }`. Calls and body files are not touched.
- `src/shared/ipc-contract.ts`: channels `renameSavedRequestFolder` (`RenameSavedRequestFolderInputSchema` `{ id, name ≤ 256 }`) and `deleteSavedRequestFolder` (id). Both return `MutationResult`.
- `src/server/ipc.ts`: both handlers. Renaming an unknown folder answers "That folder no longer exists". Deleting an unknown folder answers ok, as `deleteSavedRequest` does.
- `src/renderer/api.ts`: both channels.
- `src/renderer/app.tsx`:
  - `renameFolder` and `deleteFolder` handlers. Delete unlinks the form when its saved request was in the folder, then reloads the list.
  - Each folder heading has "Rename" (an inline `Folder name for <name>` field with "Save name" and "Cancel") and "Delete folder".
  - "Delete folder" opens an in-app `role=group` confirmation (`folder-confirm`) inside the folder: "Delete folder X and its N saved request(s)?", or "Delete folder X?" when empty, with "Delete" and "Cancel". No `window.confirm`.
- `src/index.css`: `.folder-head`, `.folder-confirm`.
- `src/core/saved-request-store.int.test.ts`: `describe('renaming and deleting folders')`, 8 cases:
  - rename trims and keeps the requests;
  - blank and duplicate (ignoring case) refused;
  - own name in another case allowed;
  - unknown rename → false;
  - delete removes exactly the folder's requests while a request in another folder and one in none remain;
  - an empty folder;
  - an unknown folder deletes nothing;
  - calls (sends, completions), including one sent from a request in the folder, unchanged.
- `e2e/saved-requests.spec.ts`: new scenario.
  - Rename a folder holding two requests.
  - Press "Delete folder": nothing is deleted yet, and the confirmation names 2. Cancel keeps both.
  - Delete removes the folder and both requests, and a request outside it stays.
- `src/server/http.int.test.ts`: the contract-coverage table calls both new channels.

**Verification**

```
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (tests first)
     × rename trims the name and keeps the folder's requests in it … (all 8 new cases)
      Tests  8 failed | 25 passed (33)        (renameFolder / deleteFolder not yet defined)
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (after)
      Tests  33 passed (33)

Red runs (standing rule), each restored afterwards:
$ (deleteFolder deletes saved requests with `{}`)
     × delete removes the folder and exactly its saved requests; requests in another folder or in none remain
     × deleting an empty folder removes only the folder
AssertionError: expected { deleted: true, savedRequests: 4 } to deeply equal { deleted: true, savedRequests: 2 }
      Tests  2 failed | 31 passed (33)
$ npm run test:e2e -- e2e/saved-requests.spec.ts -g "delete one with its saved requests"   ("Delete folder" calls onDeleteFolder directly, no confirmation)
    Error: expect(locator).toHaveCount(expected) failed
    Expected: 2
    Received: 0
    > 572 |   await expect(saved().filter({ hasText: `In ${tag}` })).toHaveCount(2);
  1 failed

$ npx playwright test e2e/saved-requests.spec.ts      (restored, rebuilt)
  11 passed (8.6s)
$ npm run typecheck && npm run lint
typecheck exit 0
All matched files use the correct format.
$ npm run test:unit
      Tests  437 passed (437)
$ npm run test:integration
      Tests  432 passed (432)
$ npm run test:e2e        (first full run, load average 11)
    Error: expect(locator).toContainText(expected) failed
  1 failed
  113 passed (7.1m)
$ npx playwright test     (second full run, same build)
  ✘ 19 e2e/edit-and-export.spec.ts:41:5 … (1.4m)   Error: locator.click: Target page, context or browser has been closed
  ✘ 81 e2e/search.spec.ts:128:5 … (5.5m)           Expected: 0  Received: 2
  2 failed
$ uptime
load averages: 11.11 8.48 6.28
$ npx playwright test e2e/edit-and-export.spec.ts e2e/search.spec.ts
  8 passed (16.7s)
$ npx playwright test     (third full run, same build)
  114 passed (1.6m)
```

PASS:
- Deleting a folder removes exactly its saved requests and no call.
- The confirmation names the count, and Cancel changes nothing.
- Both red runs failed at their assertions.

The two failed full e2e runs were under a load average of about 11. Each failed a different test outside this change, with run times of 7.1 and about 6 minutes against 1.6 normally. Both failing specs pass alone, and a third full run passed 114 of 114 on the same build. They are recorded as load-related, not as defects of this phase.

**Drift:** decision — the e2e red run had to be reworked to count under the standing rule.
- The plan's mutation ("Delete calls the operation directly") first failed at the confirmation text with "element(s) not found". The rule does not count that.
- A second mutation (the dialog shows, but the delete runs on the first click) ended on a closed-page click, also before any assertion.
- The scenario now asserts, right after "Delete folder" is pressed, that both requests are still listed ("pressing it deletes nothing by itself"). The plan's mutation then fails at that assertion (Expected 2, Received 0).

## Phase 3 — History's "Folder" facet

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `src/core/call-store.ts`:
  - `SearchQuery.folderIds`.
  - `FacetName` gains `folder`.
  - Exported `FolderRef { id, name }`.
  - `searchCalls(query, inFlight, folderOf = () => null)`.
  - `CallFacts` gains `folderId`/`folderName`, from `folderOf(send.savedRequestId)` and `''` when there is none.
  - `matches()` gains `within(query.folderIds, f.folderId)`.
  - New `folder` facet, labelled with the folder name or "No folder".
  - No import from the saved-request store.
- `src/server/ipc.ts` (`searchCalls` handler): reads `listFolders()` and `list()` from the saved-request store once per search, and passes `folderOf` built from them.
- `src/shared/ipc-contract.ts`: `SearchQuerySchema.folderIds`; `facets.folder`.
- `src/renderer/app.tsx`:
  - `Filters.folderIds`, `NO_FILTERS`, `hasFilters`, `queryOf`.
  - `FacetKey` gains `folderIds`.
  - A "Folder" facet section after "Saved request", a "Folder <name>" chip, and the selection summary ("N folder(s)").
- `src/core/search.int.test.ts`: `describe('searchCalls by folder')` with its own test database and 6 calls: two in folder A, one in B, one from a request in no folder, one from a deleted request, one with no saved request. 6 cases:
  - folder A selects its calls;
  - `''` selects the three in no folder;
  - folders OR, and AND with the saved-request filter;
  - facet labels and counts under other filters, ignoring its own selection;
  - moving a request moves its past calls;
  - no lookup puts every call in no folder.
- `e2e/search.spec.ts`: new scenario. Create a folder, save a request into it and send, send one unlinked form, search `/folder-`: the Folder option counts 1, checking it shows only the filed call, and "No folder" shows only the loose call.
- `src/shared/wire-codec.test.ts`: the search-result fixture gains `folder: []`. The schema now requires the facet.

**Verification**

```
$ npx vitest run --project integration src/core/search.int.test.ts      (tests first)
     × a folder selects the calls sent from the saved requests in it
AssertionError: expected [ 'f1', 'f2', 'f3', 'f4', 'f5', 'f6' ] to deeply equal [ 'f1', 'f2' ]
     × '' selects … / × folders combine … / × the folder facet … / × moving a saved request …   (assertion failures)
      Tests  5 failed | 14 passed (19)
$ npx vitest run --project integration src/core/search.int.test.ts      (after)
      Tests  19 passed (19)

Red runs (standing rule), each restored afterwards:
$ (factsOf caches each saved request's folder from the first search in a module-level Map)
     × moving a saved request to another folder moves its past calls in the result
AssertionError: expected [ 'f1', 'f2' ] to deeply equal [ 'f1', 'f2', 'f3' ]
     × without a folder lookup every call is in no folder
AssertionError: expected 3 to be 6 // Object.is equality
      Tests  2 failed …
$ npm run test:e2e -- e2e/search.spec.ts -g "Folder facet"      (folderIds left out of queryOf)
    Error: expect(locator).toHaveCount(expected) failed
    Expected: 1
    Received: 2
    > 258 |   await expect(resultRows()).toHaveCount(1);
  1 failed

$ npm run test:e2e -- e2e/search.spec.ts      (restored)
  8 passed (15.6s)
$ npm run typecheck && npm run lint
typecheck exit 0
All matched files use the correct format.
$ npm run test:unit
      Tests  1 failed | 436 passed (437)      (wire-codec fixture without facets.folder)
      Tests  437 passed (437)                 (fixture updated)
$ npm run test:integration
      Tests  438 passed (438)
$ npm run test:e2e
  115 passed (1.6m)
```

PASS:
- The folder facet filters and counts as specified, including the current-folder rule.
- Combined with "Saved request", it narrows further.
- Both red runs failed at their assertions.

**Drift:** decision:
- `src/shared/wire-codec.test.ts` is not named in the plan. Its contract fixture had to gain `facets.folder`: a T2.1 shape change, not a behaviour change.
- The plan's integration red was "a value fixed at the first search". It was implemented as a module-level cache in `factsOf`, the realistic way such a bug would enter.
- The e2e scenario uses a text search (`/folder-`) to open the facets, as the other search scenarios do.

## Phase 4 — documents match what runs

- **Executor:** lz-tdd → routed to lz-build
- **Status:** in-progress

**Routed:** this phase changes documentation only: `prd.md`, comments, `test-strategy.md` and `roadmap.md`. A test-first loop specifies nothing here. The plan's executor is lz-build. Run `/lz-build saved-request-folders` to execute it.

## Phase 4 — documents match what runs

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `context/foundation/prd.md`:
  - `:79` now reads "Saved (folders, one level, ADR 0004)".
  - `:126` (the decided template-versus-saved-request row) gains "Superseded 2026-11-30: saved requests are filed in folders the author creates, one level deep (ADR 0004)." The original wording is kept.
- `context/foundation/test-strategy.md`:
  - New row **T1.10**: deleting a folder removes saved requests outside it, or a call. Integration, covered by `saved-request-store.int.test.ts` and `e2e/saved-requests.spec.ts`, with the red runs named.
  - The T2.3 risk text adds folder and status. Its coverage cell changes from **gap** to "yes": `search.int.test.ts`, with the folder facet cases and the red runs, plus `e2e/search.spec.ts`.
  - The "Known gaps" line for T2.3 is removed.
  - Frontmatter: `updated: 2026-11-30`, `tiers: 10/12/10`.
  - New `revised:` line for this change.
- The code comments (`saved-request-store.ts:1-2`, `SavedRequestList` in `app.tsx`) were already changed to cite ADR 0004 in phase 1.

**Verification**

```
$ grep -rn "flat list" src/ context/foundation/prd.md
src/core/saved-request-store.ts:2:// (ADR 0004, superseding ADR 0001's flat list). …
context/foundation/prd.md:122:| How saved requests are organised: directories (as templates will be), a flat list, or tags | Author decision before Milestone 1 planning | …
context/foundation/prd.md:126:| ~~What separates a request template from a saved request …~~ | **Decided 2026-11-22 (author).** … saved requests are a flat list (ADR 0001). Superseded 2026-11-30: … (ADR 0004). |
$ grep -n "^| T2.3" context/foundation/test-strategy.md
48:| T2.3 | A history filter (environment, saved request, folder, status, date range) or search … | yes — `src/core/search.int.test.ts` …
$ grep -c "^| T2.3.*gap" context/foundation/test-strategy.md
0
$ grep -n "folder" context/foundation/test-strategy.md
13:revised: 2026-11-30 — change saved-request-folders adds T1.10 …
41:| T1.10 | Deleting a folder of saved requests removes saved requests outside it, or removes a call …
48:| T2.3 | … folder …
$ npm run lint
All matched files use the correct format.
```

PASS:
- The three remaining "flat list" lines are history: a supersession note, the original open question (`:122`), and a decided row now marked superseded. None describes current behaviour.
- T2.3 cites `search.int.test.ts` and the folder facet, not "gap".
- T1.10 exists and cites `saved-request-store.int.test.ts`.

**Drift:** decision:
- **No roadmap row.** The plan said to add one for this change under the current milestone. `roadmap.md` lists slices of M1 and M2 only, and none of the changes after M2 (history-grouping, environment-aware-history, history-status-filter, containerized-application) has a row. A row for this change would create a slice that `lz-roadmap` never cut. The roadmap is left unchanged. Recording these changes is a `/lz-roadmap` update.
- **Wider test-strategy edits.** The plan named the T2.3 cell only. The T2.3 risk text also gained "folder, status", and the stale "Known gaps" line for T2.3 was removed, so the file does not contradict its own row.

## Phase 1 — a folder can be created and a saved request filed into it

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed** — review.md fixes F1 (create-side name rules) and F2.
- No production code changed.
- F2: `e2e/saved-requests.spec.ts` gains "saving into a folder deleted meanwhile says so, resets the folder, and keeps the form".
  - Set-up: a folder is created and chosen, then deleted through `deleteSavedRequestFolder` (`callOperation`, newly imported).
  - Save: shows "That folder no longer exists", the select reads "No folder", and the URL and name are kept.
  - A second Save succeeds (no error), and the request is listed under "No folder".
- F1: no test change for the create-side rules. Mutation runs only, below.

**Verification**

```
$ npm run test:e2e -- e2e/saved-requests.spec.ts      (new step)
  12 passed (9.6s)

Red runs (standing rule), each restored afterwards (cmp against a copy: identical):
F1 — $ (folder blank check in checkedFolderName replaced by `if (false)`)
     × a blank folder name is refused
AssertionError: expected error to be instance of InvalidSavedRequestError     (the schema's min(1) throws a ZodError instead)
     × rename to a blank name or to another folder's name, ignoring case, is refused
AssertionError: promise resolved "true" instead of rejecting
      Tests  2 failed | 31 passed (33)
F1 — $ (sameName compares with `a === b`, case-sensitive)
     × a folder name already in use, ignoring case, is refused
AssertionError: promise resolved "{ …(2) }" instead of rejecting
     × rename to a blank name or to another folder's name, ignoring case, is refused
AssertionError: promise resolved "true" instead of rejecting
      Tests  2 failed | 31 passed (33)
F2 — $ npm run test:e2e -- e2e/saved-requests.spec.ts -g "folder deleted meanwhile"   (refreshSaved keeps `current` instead of resetting a vanished folder)
  first version of the step:  1 passed          ← could not detect it (see Drift)
  second version:             Error: element(s) not found (saved-request-link)   ← not counted by the rule
  final version:
    Error: expect(locator).toHaveCount(expected) failed
    Expected: 0
    Received: 1
    > 630 |   await expect(window.getByTestId('saved-requests-error')).toHaveCount(0);
  1 failed

$ npx playwright test e2e/saved-requests.spec.ts      (restored, rebuilt)
  12 passed (9.0s)
$ npm run typecheck && npm run lint
typecheck exit 0
All matched files use the correct format.
$ npm run test:unit
      Tests  437 passed (437)
$ npm run test:integration
      Tests  438 passed (438)
$ npm run test:e2e
  116 passed (1.6m)
```

PASS:
- The blank and case-insensitive duplicate rules on create, and the stale-folder reset, each fail at an assertion when removed.
- The stale-folder path is covered end to end.

**Drift:** decision — the F2 step went through three versions:
- The first asserted the select reads "No folder". It passed with the reset removed: a `<select>` whose value matches no option shows its first option, which is "No folder", so the DOM value is `''` either way.
- The second added a second Save and asserted the form's link appeared. With the reset removed it failed on "element(s) not found", which the standing rule does not count.
- The final step asserts the error is gone and the request is listed under "No folder" after the second Save. That is what the reset changes.

## Phase 2 — rename and delete a folder

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed** — review.md fix F1, rename side.
- `src/core/saved-request-store.int.test.ts`: "renaming a folder to its own name in another case is allowed" asserts `await expect(store().renameFolder(a.id, 'Orders')).resolves.toBe(true)` instead of awaiting first. A wrongful refusal now fails at the assertion rather than as a thrown error.
- The blank and duplicate rules on rename are shown red by the two create-side mutations in the Phase 1 section above. The rename test fails in both.

**Verification**

```
Red run, restored afterwards:
$ (renameFolder compares against every folder, its own included: `(f) => sameName(f.name, checked)`)
   with the old test:  Error: A folder named "Orders" already exists      (thrown before expect: not counted)
   with the new test:
     × renaming a folder to its own name in another case is allowed
AssertionError: promise rejected "Error: A folder named "Orders" already ex…" instead of resolving
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (restored)
      Tests  33 passed (33)
```

PASS: the rename rule that excludes the folder's own name fails at an assertion when removed.

**Drift:** decision — one existing test assertion changed form (`.resolves`) so that its red run counts under the standing rule. The behaviour it specifies is unchanged.

## Phase 1 — a folder can be created and a saved request filed into it

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed** — `/code-review` fixes CR1, CR2, CR3, CR9, CR10 (review.md; author: "Fix all 10").
- `src/core/saved-request-store.ts`:
  - `get` returns `folderId`, or `null` when there is none or the folder is gone (CR1).
  - New `listing()`: one read of the folders, then the requests, returning `{ savedRequests, folders }`. `list()` is its `savedRequests` (CR2).
  - Unique index `name_case_insensitive` on `savedRequestFolders.name`, with collation `en`, strength 2. It is created on first use by `createFolder` and `renameFolder`. A duplicate-key error (11000) is reported as "A folder named … already exists" (CR3). The read-then-check stays and gives the message in the usual case.
  - Optional `hooks` argument (`SavedRequestStoreHooks`), a test seam for interleavings.
- `src/shared/ipc-contract.ts`:
  - `GetSavedRequestResult.savedRequest.folderId` (CR1).
  - `FolderNameSchema` (max 256), used by `RenameSavedRequestFolderInputSchema` and the create handler (CR9).
- `src/server/ipc.ts`: `listSavedRequests` returns `store.listing()` (CR2). `createSavedRequestFolder` validates with `FolderNameSchema` (CR9).
- `src/renderer/app.tsx`:
  - `openSaved` takes the folder from `get` (CR1).
  - New `folderChosen` state. An existing saved request is sent with `folderId` only when the select was changed since it was opened or saved; new requests and Save as new always are (CR1).
  - "Add folder" is disabled while a create is in flight (CR3).
  - `onClearFolderError`: Cancel on rename or delete, starting Rename or Delete folder, and typing a new folder name clear the folder error (CR10).
- Tests:
  - `saved-request-store.int.test.ts`: `describe('folders under concurrent changes')` covering CR1, CR2, CR3 (create and rename), CR4 (two cases), CR5 and CR6/CR7. Two earlier `get` expectations gain `folderId: null`.
  - `e2e/saved-requests.spec.ts`: "saving an edit keeps a folder change made elsewhere…" (CR1) and "a failed rename shows why, and Cancel clears the message" (CR10).

**Verification**

```
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (tests first)
     × CR1 … AssertionError: expected undefined to be '05fc6c72-…'
     × CR2 … TypeError: hooked.listing is not a function            (not a behaviour red; see mutation below)
     × CR3 (create) … AssertionError: expected [ … ] to have a length of 1 but got 2
     × CR3 (rename) … AssertionError: expected 1 to be 2
      Tests  7 failed | 33 passed (40)
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (after; 2 get expectations gained folderId: null)
      Tests  40 passed (40)

Red runs (standing rule), each restored afterwards (cmp: identical):
CR2 $ (listing returns `await listFolders()` read again after the requests, as list() + listFolders() did)
AssertionError: expected [ { …(5) } ] to deeply equal []
CR3 $ (ensureNameIndex not called)
     × CR3 — two creates of the same name at once store one folder
AssertionError: expected [ { status: 'fulfilled', …(1) }, …(2) ] to have a length of 1 but got 3
     × CR3 — two renames to the same name at once leave the names unique
CR1 $ npm run test:e2e -- e2e/saved-requests.spec.ts -g "folder change made elsewhere"   (saveForm always sends folderId)
    Error: expect(locator).toHaveCount(expected) failed   Expected: 1   Received: 0
    > 694 |   await expect(folder(second).filter({ hasText: `Moved ${tag}` })).toHaveCount(
CR10 $ npm run test:e2e -- e2e/saved-requests.spec.ts -g "Cancel clears the message"   (rename Cancel without onClearFolderError)
    Error: expect(locator).toHaveCount(expected) failed   Expected: 0   Received: 1

$ npx playwright test e2e/saved-requests.spec.ts      (restored, rebuilt)
  14 passed (9.7s)
$ npm run typecheck && npm run lint
typecheck exit 0
All matched files use the correct format.
$ npm run test:unit
      Tests  437 passed (437)
$ npm run test:integration
      Tests  446 passed (446)
$ npm run test:e2e
  118 passed (1.7m)
```

PASS: CR1, CR2, CR3, CR9 and CR10 are fixed. Each behaviour fix fails at an assertion when removed. CR9 is a refactor with no behaviour change; the existing name-limit behaviour is unchanged.

**Drift:** decision — these go beyond plan.md, as review.md anticipated:
- **Unique index.** A new index on `savedRequestFolders`, created on first folder create or rename, with no migration: no installation has folders yet.
- **New fields and API.** `GetSavedRequestResult` gains `folderId`, and the store gains `listing()`, `folderOfSavedRequests()` and test hooks.
- **Save sends the folder only when chosen.** Save no longer always sends `folderId`. The plan said "the renderer always sends `folderId` on Save", which CR1 showed reverts moves made elsewhere.
- **Untested guard.** The "Add folder" disable (CR3) has no test of its own; the unique index is the guard, and it is tested.
- **CR1 mutation re-run.** The first attempt did not apply, because lint had reformatted the line. Its "1 passed" was discarded and the mutation re-run on the current text.

## Phase 2 — rename and delete a folder

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed** — `/code-review` fixes CR4 and CR5.
- `src/core/saved-request-store.ts`:
  - CR4: `create` and `update` check after writing that the folder they filed into still exists.
    - `create`: if the folder is gone, the new request is deleted and "That folder no longer exists" is thrown.
    - `update`: if the folder is gone, `folderId` is unset (the edit is kept, in no folder) and the same error is thrown.
  - CR4: `deleteFolder` runs a second `deleteMany({ folderId })` after removing the folder, for saves that landed between its steps. `savedRequests` counts both passes. New hook `afterFolderRequestsDeleted`.
  - CR5: `renameFolder` returns false for a gone folder before checking the name.

**Verification**

```
$ (tests first)
     × CR4 — a save filing into a folder deleted during the save is refused … AssertionError: promise resolved "{ …(2) }" instead of rejecting
     × CR5 — renaming a folder that is gone reports false … AssertionError: promise rejected "Error: A folder named "taken" already exi…" instead of resolving
Red runs, restored afterwards:
CR4 $ (post-write checks replaced by `if (false)`)
AssertionError: promise resolved "{ …(2) }" instead of rejecting
CR4 $ (second sweep in deleteFolder removed)
     × CR4 — a request saved into a folder between its delete steps goes with the folder
AssertionError: expected 1 to be +0 // Object.is equality
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts
      Tests  41 passed (41)
```

PASS: no saved request keeps the id of a deleted folder under either interleaving, and renaming a gone folder reports it as gone.

**Drift:** decision:
- **Delete under a racing save.** Without transactions (MongoDB runs standalone, `db.hello().setName` is empty), the delete is made consistent by order: requests, folder, a second sweep, plus a check after each save. It is not atomic.
- **Racing update outcome.** An `update` that races a folder delete keeps its edited content, unfiled, and reports an error. A racing `create` stores nothing.

## Phase 3 — History's "Folder" facet

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed** — `/code-review` fixes CR6, CR7, CR8.
- `src/core/saved-request-store.ts`: `folderOfSavedRequests()` returns `Map<savedRequestId, Folder>`, from one folder read and a `{ folderId }` projection of filed requests. Requests whose folder is gone are left out (CR6, CR7).
- `src/server/ipc.ts` (`searchCalls`): uses `folderOfSavedRequests()` in place of `listFolders()` + `list()` and its own existence lookup (CR6, CR7). This replaces the F3 divergence: the handler now reads a projection, as plan.md said.
- `src/core/folder.ts` (new): `interface Folder { id, name }`. `SavedRequestFolder` (store) and `FolderRef` (call store) are aliases of it, so the two stores share one shape and still do not import each other (CR8).

**Verification**

```
$ (tests first) CR6/CR7 … TypeError: store(...).folderOfSavedRequests is not a function      (not a behaviour red)
Red run, restored afterwards:
$ (a request whose folder is gone still mapped, as `{ id, name: '' }`)
     × CR6/CR7 — folderOfSavedRequests maps each filed request to its folder, and a gone folder to none
AssertionError: expected { …(2) } to be null
$ npx vitest run --project integration src/core/search.int.test.ts
      Tests  19 passed (19)          (inside the full integration run, 446 passed)
$ npm run test:e2e -- e2e/search.spec.ts    (inside the full run, 118 passed)
```

PASS: the Folder facet reads each saved request's current folder from one store method, and the gone-folder rule lives in one place.

**Drift:** decision — `src/core/folder.ts` is a new file. The reviewer suggested importing the contract's type into core; core imports nothing from `src/shared/`, so the shared shape lives in core instead.

## Phase 1 — a folder can be created and a saved request filed into it

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

**Changed** — second `/code-review` (run after the CR1–CR10 fixes). Findings 1, 3, 4, 5, 7, 8 and 10 here. 2 is under Phase 2; 6 and 9 under Phase 3. All fixed.
- `src/core/saved-request-store.ts`:
  - Finding 3: the folder-name index is created once per `Db` (module-level `WeakMap`), not once per store. A failed creation is removed from the map, so a later write retries.
  - Findings 4 and 5: the read-then-check name pre-checks in `createFolder` and `renameFolder` are removed, along with `sameName`. The unique index, with collation `en` strength 2, is the only rule, and its duplicate-key error gives "A folder named … already exists". The pre-check's process-locale comparison can no longer disagree with the index.
  - Finding 10: `list()` is kept as `listing().savedRequests`. Its folder read is what makes a gone folder read as none, so it cannot be dropped. Production code uses `listing()`.
- `src/renderer/app.tsx`:
  - Finding 1: when `refreshSaved` drops a vanished folder from the select, it also clears `folderChosen`, so the fallback to "No folder" is not sent as a choice.
  - Finding 7: `refreshSaved` resolves the listed request ids (or `null`). `deleteFolder` unlinks the form when its request is not in the list reloaded after the delete, in place of this tab's copy from before it.
  - Finding 8: `openSaved` reloads the list when the opened request's folder is not among the loaded folders, so the select gets an option for it.
- Tests:
  - `saved-request-store.int.test.ts`: "R3 — the folder-name index is created once across stores on the same database".
  - `e2e/saved-requests.spec.ts`: `describe('folders changed in another tab')` with R1, R7 and R8. The other tab is simulated through `callOperation`.

**Verification**

```
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts      (R3 test first)
     × R3 — the folder-name index is created once across stores on the same database
AssertionError: expected 3 to be less than or equal to 1
$ (after)      Tests  43 passed (43)
$ npm run test:e2e -- e2e/saved-requests.spec.ts
  17 passed (11.4s)

Red runs (standing rule), each restored afterwards (cmp: identical):
R1 $ (the refreshSaved updater drops the folder but leaves folderChosen true)
    Error: expect(locator).toHaveCount(expected) failed   Expected: 1   Received: 0
    > 797 |     ).toHaveCount(1);          (the request left its folder)
R7 $ (unlink judged from the requests this tab listed in the folder before the delete)
    Error: expect(locator).toHaveCount(expected) failed   Expected: 0   Received: 1
    > 820 |     await expect(window.getByTestId('saved-request-link')).toHaveCount(0);
R8 $ (no reload for an unknown folder)
    Error: expect(locator).toHaveText(expected) failed   Expected: "New 8b4aa3"   Received: "No folder"
4/5 $ (ensureNameIndex not called; with the pre-check gone, nothing else checks names)
     × a folder name already in use, ignoring case, is refused
     × rename to a blank name or to another folder's name, ignoring case, is refused
     × CR3 — two creates of the same name at once store one folder
     × CR3 — two renames to the same name at once leave the names unique
      Tests  4 failed | 39 passed (43)

$ npm run typecheck && npm run lint
typecheck exit 0
All matched files use the correct format.
$ npm run test:unit
      Tests  437 passed (437)
$ npm run test:integration
      Tests  448 passed (448)
$ npm run test:e2e
  121 passed (1.7m)
```

PASS: each finding with a behaviour (1, 3, 4/5, 7, 8) fails at an assertion when its fix is removed. Finding 10 is a kept API with a stated reason.

**Drift:** decision:
- **Index now the only uniqueness check.** Folder-name uniqueness rests on the index alone. The earlier phase 1 entry's mutation "sameName compares with `a === b`" no longer applies, because `sameName` is gone. The index mutation above replaces it as the red run for the duplicate-name rule.
- **Finding 10 not removed.** It is kept, as stated above.

## Phase 2 — rename and delete a folder

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

**Changed** — second `/code-review`, finding 2.
- `src/core/saved-request-store.ts`: `deleteFolder`'s second pass unsets `folderId` (`updateMany … $unset`) instead of deleting. A request filed or moved into the folder between the delete's steps was not among the requests the confirmation counted. It now stays, in no folder, rather than being deleted. `savedRequests` counts only the first pass.
- `saved-request-store.int.test.ts`:
  - The CR4 mid-delete test is renamed ("…is not filed under the gone folder"). Its assertion, no request keeps the folder's id, is unchanged.
  - New "R2 — an existing request moved into a folder between its delete steps survives, in no folder".

**Verification**

```
$ (R2 test first, against the deleting second pass)
     × R2 — an existing request moved into a folder between its delete steps survives, in no folder
AssertionError: expected { deleted: true, savedRequests: 1 } to deeply equal { deleted: true, savedRequests: +0 }
$ (after)      Tests  43 passed (43)
```

PASS: a saved request that was never in the folder is not deleted with it, and none keeps the gone folder's id.

**Drift:** decision — this reverses the earlier phase 2 entry's rule for late arrivals. The CR4 entry said a request saved between the steps "goes with the folder". It now stays, unfiled. A late arrival is not in the count the user confirmed, and an existing request moved in late was never in the folder at all.

## Phase 3 — History's "Folder" facet

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

**Changed** — second `/code-review`, findings 6 and 9.
- `src/core/call-store.ts`:
  - Finding 6: `searchCalls`' `folderOf` accepts a function or a promise of one, awaited together with the calls (`Promise.all`).
  - Finding 9: the `FolderRef` alias is removed; `Folder` from `./folder` is used directly.
- `src/server/ipc.ts`: the search handler starts `folderOfSavedRequests()` and passes the promise, so the folder reads and the call scan overlap (finding 6).
- `src/core/saved-request-store.ts`: the `SavedRequestFolder` alias is removed and `Folder` used directly (finding 9).

**Verification**

```
$ npx vitest run --project integration src/core/search.int.test.ts
      Tests  19 passed (19)
$ npm run test:integration       Tests  448 passed (448)
$ npm run test:e2e               121 passed (1.7m)      (includes the Folder facet scenario)
```

PASS: the search tests, which pass `folderOf` as a function, and the e2e Folder facet scenario, which goes through the promise path, both pass. Finding 6 is a latency change with no observable behaviour, so it has no red run. Finding 9 is a type-only change, checked by `npm run typecheck`.

**Drift:** none — the findings named these lines.

## Phase 2 — rename and delete a folder

- **Executor:** lz-build (test-first for each finding with a behaviour)
- **Status:** done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

**Changed** — third `/code-review`, findings S1, S2, S5, S6 and S8 (`review.md`, "S1–S10"). The author chose "Simplify" for the concurrent-change findings.
- `src/core/saved-request-store.ts`:
  - S1: `create` no longer re-checks the folder after the insert. It no longer deletes the new request and throws.
  - S2: `update` no longer re-checks the folder after the write. It no longer unsets `folderId` and throws.
  - `deleteFolder` no longer runs the second `updateMany` that unset `folderId` on late arrivals.
  - A request whose folder is deleted during its save keeps a `folderId` naming a gone folder. `get`, `listing` and `folderOfSavedRequests` already read that as no folder (CR1, CR2, CR6/CR7).
  - S6: when `ensureNameIndex` fails with a duplicate key, every folder write throws `InvalidSavedRequestError("Two folders have the same name, ignoring case. Delete one of them, then try again.")`. Before, the raw MongoDB error reached the user. `deleteFolder` does not need the index, so Delete clears the clash.
- `src/core/saved-request-store.int.test.ts`:
  - The CR4 test "a save filing into a folder deleted during the save is refused" is replaced by "S1/S2 — … succeeds, and the request reads as in no folder".
  - The CR4 test "a request filed into a folder between its delete steps …" and the R2 test are merged into "R2 — a request created or moved into a folder between its delete steps survives, in no folder". It asserts through `get` and `listing`, not the raw `folderId`.
  - Added "S6 — …". It runs on its own fresh database, so the index does not exist yet.
- `src/renderer/app.tsx`:
  - S5: `refreshSaved` reads the form's folder through `formFolderIdRef`, then calls `setFormFolderId(null)` and `setFolderChosen(false)` directly. Before, `setFolderChosen` was called inside the `setFormFolderId` updater.
  - An effect was not used: it would reset a folder opened before the list holding it arrived (second review, 8).
  - S8: the rename form has a `renameBusy` guard, and "Save name" is disabled while a rename is in flight.
- `e2e/saved-requests.spec.ts`: added "S8 — Save name is unavailable while a rename is in flight, so a double Enter renames once".

**Verification**

```
$ (S1/S2, S6 first, against the code before the fix)
     × S1/S2 — a save filing into a folder deleted during the save succeeds, and the request reads as in no folder
Error: That folder no longer exists
     × S6 — when stored folders share a name ignoring case, folder writes say so, and deleting one clears it
AssertionError: expected a thrown error to be Error: Two folders have the same name, ig…   (received MongoServerError E11000, "Index build failed")
$ (S1/S2 corrected so the update files into its own folder; see Drift) Tests  43 passed (43)
$ (M1: create's post-insert recheck restored)    × S1/S2 …  Error: That folder no longer exists
$ (M2: update's post-write recheck restored)     × S1/S2 …  AssertionError: promise rejected "Error: That folder no longer exists" instead of resolving
$ (M3: listing without the gone-folder rule)     × S1/S2 …  × R2 …  AssertionError: expected [ …(2) ] to deeply equal [ null, null ]
$ (M4: S6's duplicate-key mapping removed)       × S6 …  AssertionError: expected a thrown error to be Error: Two folders have the same name, ig…
$ cmp src/core/saved-request-store.ts <copy>     restored
$ (S8 guard and disabled removed)                × S8 …  Expected: 1  Received: 2  (expect(calls).toBe(1))
$ (S8 with the fix) npx playwright test e2e/saved-requests.spec.ts -g "S8" --repeat-each 5     5 passed
$ (S5 reset removed)  × saving into a folder deleted meanwhile says so, resets the folder, and keeps the form
                      × R1 — a chosen folder deleted elsewhere does not take an existing request out of its folder on Save
                      Expected: 0  Received: 1  (saved-requests-error toHaveCount(0))
$ cmp src/renderer/app.tsx <copy>                restored
```

The full gates are in the phase 4 entry below.

PASS: a save that races a folder delete is kept and reported as a success, and reads as in no folder. A late arrival during a folder delete survives, in no folder. An index that cannot be built gives a message naming the remedy. A double Enter renames once. The vanished-folder reset is unchanged in behaviour (S5 is a refactor; the two existing tests that guard it fail without it).

**Drift:** decision:
- This removes behaviour added by CR4 and R2 (earlier phase 2 entries). A save into a folder deleted during the save is no longer refused, or deleted on create. It succeeds, and the request reads as in no folder. The author chose "Simplify" (2026-12-01): each earlier race fix produced new cases (CR4 → R2 → S1, S2).
- R2's rule holds: late arrivals are not deleted. It now holds through the gone-folder read rule rather than a second sweep. A stored document can keep a `folderId` naming a folder that no longer exists. Folder ids are random UUIDs, so a new folder cannot take that id.
- The first S1/S2 test version also failed after the fix: its update re-used the folder the create step had already deleted, so the update's own pre-write check refused it correctly. The test was corrected to give the update its own folder, then shown red against each restored recheck (M1, M2).
- The S6 message first said "Delete or rename one of them in the database". Rename also needs the index, so the message names Delete only.

## Phase 3 — History's "Folder" facet

- **Executor:** lz-build (test-first for S4 and S7)
- **Status:** done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

**Changed** — third `/code-review`, findings S4, S7 and S9.
- `src/core/call-store.ts`:
  - S7: the folder facet's options are sorted by label, with "No folder" (`''`) last.
  - S9: `searchCalls`' `folderOf` is `Promise<ReadonlyMap<string, Folder>>`, defaulting to an empty map. `factsOf` reads it with `get`.
- `src/server/ipc.ts`: passes `folderOfSavedRequests()` directly, with no `.then` wrapper (S9).
- `src/core/search.int.test.ts`:
  - The lookup fixtures are Maps, wrapped in `Promise.resolve` (S9, a signature change).
  - Added "S7 — folder options are ordered by name, with "No folder" last".
- `src/renderer/app.tsx`: S4: a `folderKey` (the folders, and each saved request's id and `folderId`) is added to the search effect's dependencies. A folder create, rename or delete, or a move, re-runs an active search.
- `e2e/search.spec.ts`: added "S4 — renaming a folder while a search is active updates the Folder facet".

**Verification**

```
$ (S7 first)  × S7 — folder options are ordered by name, with "No folder" last
              - Expected ["Billing","Orders API","No folder"]  + Received ["Orders API","Billing","No folder"]
$ (S4 first)  ✘ S4 — renaming a folder while a search is active updates the Folder facet
              Expected: 0  Received: 1   > await expect(facet('Folder', before)).toHaveCount(0);
$ (after)  npx vitest run --project integration src/core/search.int.test.ts    Tests  20 passed (20)
$ (after)  npx playwright test e2e/search.spec.ts -g "S4"                     1 passed
```

PASS: Folder options are ordered by name with "No folder" last. A rename in the Saved tab shows in the active search's facet. S9 is a signature change with no observable behaviour, checked by `npm run typecheck` and the search tests.

**Drift:** decision:
- S4's first red stopped on "element not found" for the new label. Under the standing rule that does not count. The assertions were reordered so the red stops on the stale old label still present (Expected 0, Received 1).
- The S9 test edits are a signature change, not a behaviour change: the fixtures express the same folder assignments as Maps.

## Phase 4 — documents match what runs

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

**Changed** — review F5.
- `context/foundation/test-strategy.md`:
  - T1.10's coverage cell now names the concurrent-change cases under the simplified delete: R2, S1/S2 with their red runs, and S3 accepted.
  - A `revised: 2026-12-01` line is added and `updated:` is set to 2026-12-01. Tiers are unchanged (10/12/10).

**Verification**

```
$ npm run typecheck                 tsc --noEmit (no errors)
$ npm run lint                      All matched files use the correct format.  (after npm run lint:fix reformatted saved-request-store.int.test.ts and ipc.ts)
$ npm run test:unit                 Test Files  17 passed (17)   Tests  437 passed (437)
$ npm run test:integration          Test Files  16 passed (16)   Tests  449 passed (449)   (re-run after the formatting fix)
$ npm run test:e2e                  123 passed (1.7m)   load average 6.68
$ grep -n "T1.10" context/foundation/test-strategy.md   the row names R2, S1/S2 and the S3 acceptance
```

PASS: every gate passes. T1.10's cell matches the tests as they now stand.

**Drift:** none.

## Phase 2 — rename and delete a folder

- **Executor:** lz-build (test-first for each finding with a behaviour)
- **Status:** done
- **Started:** 2026-12-02
- **Finished:** 2026-12-02

**Changed** — fourth `/code-review`, findings T1, T2, T3 and T7 (`review.md`, "T1–T9"). The author's decision: "Do as you said, fix 1-5 and 7".
- `src/core/saved-request-store.ts`:
  - T3: the S6 message now reads "Two folders have the same name, ignoring case. Rename one of them, then try again." The earlier text named Delete, which also deletes the folder's saved requests.
  - T3: when the index cannot be built, `renameFolder` checks for a clash with a query under the index's collation (`NAME_COLLATION`, now shared with the index), then renames. A later write builds the index once the names are unique. `createFolder` still requires the index.
  - T7: `deleteFolder` uses `folderExists`.
- `src/core/saved-request-store.int.test.ts`: the S6 test is replaced by "T3 — when stored folders share a name ignoring case, create says to rename one, and a rename resolves it". It checks:
  - create is refused with the new message;
  - a rename to a clashing name is refused;
  - a rename to a free name succeeds;
  - create then works;
  - the rebuilt index refuses a clash.
- `src/renderer/app.tsx`:
  - T1: a `folderChoices` counter goes up on each Folder select change. `saveForm` records it when Save is pressed, and on success sets `folderChosen` to false only when no change was made while the save was in flight.
  - T2: `refreshSaved` sets the select to the listed folder of the open saved request, when the select was not changed (`formLinkRef`, `folderChosenRef`). The S5 reset of a vanished folder still applies when no linked request is listed.
- `e2e/saved-requests.spec.ts`: added "T1 — a folder chosen while a Save is in flight is filed by the next Save" and "T2 — the Folder select follows a move made elsewhere when the list reloads".

**Verification**

```
$ (T3 first)   × T3 …  AssertionError: expected a thrown error to be Error: Two folders have the same name, ig…  (old message)
$ (after)      npx vitest run --project integration src/core/saved-request-store.int.test.ts     Tests  43 passed (43)
$ (M1: rename fallback removed, error rethrown)  × T3 …  AssertionError: expected a thrown error to be Error: A folder named "AUTH" already exis…  (received the shared-name error)
$ (M2: fallback's clash check removed)          × T3 …  AssertionError: promise resolved "true" instead of rejecting
$ cmp src/core/saved-request-store.ts <copy>     restored
$ (T1, T2 first, against the code before the fix)
  ✘ T1 — a folder chosen while a Save is in flight is filed by the next Save
    Expected: 1  Received: 0   > inFolder(`Second ${t}`).filter({ hasText: `Chosen late ${t}` }) toHaveCount(1)
  ✘ T2 — the Folder select follows a move made elsewhere when the list reloads
    Expected: "Now 450b7c"  Received: "Was 450b7c"
$ (after)  T1 ✓  T2 ✓
```

PASS: a rename resolves a case clash without deleting anything. A folder chosen during an in-flight Save is filed by the next Save. The select follows a move made elsewhere. T7 is a refactor covered by the existing delete tests.

**Drift:** none. The findings named these lines. T3 changes the S6 message recorded on 2026-12-01.

## Phase 3 — History's "Folder" facet

- **Executor:** lz-build (test-first for T4)
- **Status:** done
- **Started:** 2026-12-02
- **Finished:** 2026-12-02

**Changed** — fourth `/code-review`, findings T4 and T5.
- `src/renderer/app.tsx`:
  - T4: `SearchFilters` takes `folders`, and the Folder chip names the folder from that list. "Deleted folder" now means the folder is gone. Before, it was shown whenever the facet had no option for the folder.
  - T5: `folderKey` is built in a `useMemo` on `[folders, savedRequests]`.
- `e2e/search.spec.ts`: added "T4 — the Folder chip keeps the name of a folder that has no calls any more". The request is moved out through the operation, as from another tab: while a search is active, the results view replaces the form. Adding a folder reloads this tab's list.

**Verification**

```
$ (T4 first)  ✘ T4 — the Folder chip keeps the name of a folder that has no calls any more
              Expected: 0  Received: 1   > await expect(button('Remove Folder Deleted folder')).toHaveCount(0);
$ (after)     ✓ T4
```

PASS: the chip shows the folder's name while the folder exists. T5 has no observable behaviour; S4's e2e test covers the search re-run it keys.

**Drift:** decision — the first T4 test version moved the request through the form. With a search active the form is not on screen, so the step waited until the timeout. The move goes through the operation instead. This is the same simulation the "folders changed in another tab" tests use.

## Phase 4 — documents match what runs

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-02
- **Finished:** 2026-12-02

**Changed**
- `context/foundation/test-strategy.md`:
  - T2.3's e2e cell names the S4 and T4 scenarios, under the standing rule.
  - A `revised: 2026-12-02` line is added and `updated:` is set to 2026-12-02.
- `context/changes/saved-request-folders/review.md`: the T1–T9 dispositions are recorded, and `delegated-to` names four passes.

**Verification**

```
$ npm run lint                All matched files use the correct format.   (after npm run lint:fix)
$ npm run typecheck           tsc --noEmit (no errors)
$ npm run test:unit           Tests  437 passed (437)
$ npm run test:integration    Tests  449 passed (449)
$ npm run test:e2e            126 passed (1.7m)   load average 3.13
```

PASS: every gate passes.

**Drift:** none.

## Phase 2 — rename and delete a folder

- **Executor:** lz-build (test-first for U5 and U6)
- **Status:** done
- **Started:** 2026-12-02
- **Finished:** 2026-12-02

**Changed** — fifth `/code-review`, findings U3, U5, U6 and U8 (`review.md`, "U1–U10"). The author's decision: "Do as you said, fix 3, 5, 6 and 8".
- `src/renderer/app.tsx`:
  - U5: when a chosen folder is gone, `refreshSaved` sets the select to the folder the list has the open saved request in. It falls back to "No folder" only for a new form. Before, the select read "No folder" after a failed Save while the request stayed in its folder.
  - U6: the rename field's `onChange` calls `onClearFolderError()`, as the new-folder field does.
- `src/core/saved-request-store.ts`: U8: `renameFolder`'s fallback only checks for a clash, then falls through to the single `updateOne`. That update still maps a duplicate key to `taken`.
- `src/server/ipc.ts`: U3: `folderOfSaved.catch(() => {})` marks the folder read's rejection as handled. If the call scan fails first, the search still returns `{ ok: false }` with the scan's error.
- `e2e/saved-requests.spec.ts`:
  - R1 now checks that, after the failed Save, the select shows the request's folder (U5).
  - "a failed rename shows why, and Cancel clears the message" now checks that typing clears the message (U6).

**Verification**

```
$ (U5 first)  ✘ R1 — a chosen folder deleted elsewhere does not take an existing request out of its folder on Save
              Expected: "Home 6639b7"  Received: "No folder"
$ (U6 first)  ✘ a failed rename shows why, and Cancel clears the message
              Expected: 0  Received: 1   > await expect(window.getByTestId('folder-error')).toHaveCount(0);
$ (after)     R1 ✓   a failed rename shows why ✓
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts    Tests  43 passed (43)   (U8: T3 and the rename tests)
$ npm run lint                All matched files use the correct format.   (after npm run lint:fix)
$ npm run typecheck           tsc --noEmit (no errors)
$ npm run test:unit           Tests  437 passed (437)
$ npm run test:integration    Tests  449 passed (449)
$ npm run test:e2e            126 passed (1.7m)   load average 2.33
```

PASS: after a failed Save, the select shows the folder the request is in. Typing in the rename field clears a stale message. U8 is a refactor, covered by T3, CR3, CR5 and the rename tests.

U3 has no red run. It needs the call scan to fail before `Promise.all` attaches to the folder read, which no test arranges. The guard is one line and is checked by reading only.

**Drift:** none. The findings named these lines. The author chose to run no further `/code-review` pass after these fixes.
