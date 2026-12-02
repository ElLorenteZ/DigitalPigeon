---
change_id: saved-request-folders
status: draft
produced-by: lz-plan
created: 2026-11-30
updated: 2026-11-30
revision: 2 (plan review 2026-11-30: red runs for the confirmation and the facet wiring; folderId semantics; stale folder on save; folder-name rule; risk row for saved-request deletion)
inputs: [change.md, frame.md, research.md, decisions/0004]
---

# Plan: Folders for saved requests, and History filtered by folder

## Approach

Folders are a new collection, `savedRequestFolders` (`{ _id, schemaVersion: 1, name, createdAt }`). A saved request gains an optional `folderId`. That follows ADR 0004: one level, and a saved request in at most one folder or none. Folder membership lives on the saved request, so filing, moving and unfiling a request is one field on one document. A `folderId` whose folder does not exist reads as "No folder" everywhere. A crash between the steps of a folder delete therefore never shows a request in a folder that is gone.

History's new "Folder" facet uses the saved request's **current** folder (author, 2026-11-30). What a send records does not change. A call's folder is computed at search time: `send.savedRequestId` → that saved request's `folderId` → the folder, using the same fact/facet/`within` pattern as the other five facets (`call-store.ts:311-381`). The server builds the saved-request → folder map once per search and passes it into `searchCalls`. `call-store.ts` therefore does not import the saved-request store, and calls stay insert-only (T1.1). The existing "Saved request" facet stays as the filter by "template" (frame.md).

UI:
- The Saved tab groups the list under folder headings, with "No folder" last, and gains a "New folder" input.
- Each folder heading has Rename and Delete. Delete asks for an in-app confirmation (not `window.confirm`) that names how many saved requests go with the folder (author: "Delete them too").
- The save bar gains a "Folder" select. It files a new request and moves an existing one on Save. It defaults to the open saved request's folder, or "No folder".

The property that makes this shape right: nothing about a send changes, so no stored call is migrated or reinterpreted, and the folder filter covers every call already linked to a saved request.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Folder recorded on each send (snapshot, like `environment`) | The author chose the current folder. A snapshot needs a new field on the strict `SendDocSchema` (`call-schema.ts:46`) and covers only calls sent after this change. |
| A `folder` name string on the saved request, no folder collection | A folder with no requests in it could not exist. Rename would have to update every member, and two folders could not be told apart from one typo. Templates do this (`TemplateDoc.directory`), but their directories are generated, not created by hand. |
| Folders as a list embedded in a settings document | Saved requests would reference ids inside another document with no collection of their own. The `settings` collection holds app state, not user content (`environment-store` keeps environments in their own collection). |
| Filter History by folder by expanding the folder to its saved-request ids in the renderer | The facet needs counts per folder across all calls. Only the server sees all calls (history-grouping record: "only the store sees all of history"). |
| Moving a saved request with a "Move to" control on each list row | Two ways to file a request. The save-bar select files new requests anyway; one control is enough for the first version. |
| Deleting a folder moves its saved requests out, or only empty folders can be deleted | Offered 2026-11-30. The author chose "Delete them too". |

## Out of scope

- Nested folders (ADR 0004), tags, and drag-and-drop.
- Imported templates and their directories. No template link is recorded on a send (frame.md).
- A "Folder" grouping mode in History ("By request" / "By day" stay as they are). The folder is a filter facet only.
- Undo for a folder delete. Saved requests had no Undo before this change, and calls keep their own Undo (slice 8).
- Ordering folders other than by name. Moving several saved requests at once.
- Body files of deleted saved requests: left for the existing orphan sweep, which already treats `savedRequests` references as live (`call-store.ts:420-431`). The sweep is not changed.
- Re-checking the UI against the Pencil design. The pen.dev MCP limit blocks reading it (frame.md). The layout follows the existing Saved list and Templates tree until it can be read.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | Adding an optional `folderId` to the strict `SavedRequestDocSchema` (`saved-request-store.ts:64-76`) keeps every existing saved-request document readable | Existing saved requests fail `get` and cannot be opened. Phase 1 | yes. Verified by reading: optional fields accept absence under `strictObject`. Phase 1's test parses a stored v1 document without the field (T2.2) |
| A2 | Building a saved-request → folder map per search is cheap at single-user sizes | Search slows. Phase 3 | no. One projection over a collection that is a list on one screen (ADR 0001 context). T3.5 is manual |
| A3 | Deleting saved requests in bulk leaves their body files for the sweep without breaking anything | Leftover files grow until the sweep runs, as they do today after one delete (`saved-request-store.ts:4-5`) | no. Same behaviour as today's single delete |
| A4 | The History facet list renders a sixth section the same way as the five existing ones (`app.tsx:4040-4060`) | Phase 3 needs layout work | no |

No load-bearing assumption is unverified.

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | A folder can be created and a saved request saved into it; the Saved tab shows it under that folder | store, contract, ipc, app.tsx, tests | lz-tdd | integration + e2e command |
| 2 | A folder can be renamed, and deleted together with its saved requests after a confirmation naming the count | store, contract, ipc, app.tsx, tests | lz-tdd | integration + e2e command |
| 3 | History's search offers a "Folder" facet with counts that selects calls by their saved request's current folder | call-store, ipc, contract, app.tsx, tests | lz-tdd | integration + e2e command |
| 4 | Documents match: PRD, store comment, test-strategy rows | prd.md, saved-request-store.ts, test-strategy.md, roadmap.md | lz-build | grep |

### Phase 1 — a folder can be created and a saved request filed into it

**Changes:**
- `src/core/saved-request-store.ts`:
  - `SavedRequestDocSchema` gains `folderId: z.string().min(1).optional()`.
  - `create` and `update` take an optional `folderId`. An id files the request there. `null` means "No folder". On `update`, an absent `folderId` keeps the current folder, so a caller that does not know about folders never unfiles a request. An unknown folder id is refused with `InvalidSavedRequestError`, and the saved request is not changed.
  - `list` returns `folderId`, with `null` when the field is absent or its folder no longer exists.
  - New `listFolders()` and `createFolder(name)`. The name is trimmed and must not be empty. A name equal to an existing folder's, compared case-insensitively, is refused (author, 2026-11-30: "Unique"). The reason is that a folder heading and a facet option show only the name, with no method or URL to tell two apart, unlike environments and saved requests (`app.tsx:1863`). Folders are listed by name.
  - The header comment drops "one flat list" (phase 4 checks it).
- `src/shared/ipc-contract.ts`:
  - `SavedRequestListing` gains `folderId: string | null`.
  - `ListSavedRequestsResult` gains `folders: { id, name }[]`.
  - `SaveSavedRequestInputSchema` (`:242`) gains `folderId?: string | null`.
  - New channel `createSavedRequestFolder`.
- `src/server/ipc.ts`: wiring next to `listSavedRequests` (`:470`).
- `src/renderer/app.tsx`:
  - `SavedRequestList` (`:1865`) groups under folder headings, with "No folder" last, and gets a "New folder" input.
  - `SavedRequestBar` (`:1814`) gets a "Folder" select, defaulting to the linked request's folder. The renderer always sends `folderId` on Save: the selected id, or `null`.
  - A Save refused because the selected folder no longer exists shows the server's message in the save bar's error (`saved-requests-error`), refreshes the list, and resets the select to "No folder". The form keeps what was typed.
- Tests:
  - `src/core/saved-request-store.int.test.ts`: create a folder, file into it, move with `update`, unfile with `null`, unknown folder refused, duplicate and blank names refused, and a stored v1 document without `folderId` still read.
  - `saved-request-store.int.test.ts` also covers: `update` without `folderId` keeps the folder.
  - `e2e/saved-requests.spec.ts`: new scenario "create a folder, save a request into it, it is listed under the folder, and reopening it shows the folder in the select".

**Verification:**

```
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts
expected: all pass, including the folder cases
$ npm run test:e2e -- e2e/saved-requests.spec.ts
expected: all pass, including the new folder scenario
$ npm run typecheck && npm run lint
```

Red runs (standing rule):
- With `list` returning the stored `folderId` without checking that the folder exists, the "dangling folder reads as No folder" case fails.
- With the select's value not sent on Save, the e2e scenario fails at the folder heading.
- With `update` treating an absent `folderId` as `null`, the "update without folderId keeps the folder" case fails.

**Done when:** a request saved with a folder chosen appears under that folder after a reload. Existing saved requests appear under "No folder". Both red runs are recorded.

**Executor:** lz-tdd. Store behaviour is specifiable first. The e2e scenario follows T2.7's pattern for UI wiring.

### Phase 2 — rename and delete a folder

**Changes:**
- `src/core/saved-request-store.ts`:
  - `renameFolder(id, name)`, with the same name rules as create.
  - `deleteFolder(id)` deletes the saved requests with that `folderId`, then the folder, and returns `{ deleted: boolean, savedRequests: number }`. Order: requests first, then the folder. A crash in between leaves an empty folder, never requests filed under a missing folder.
- `src/shared/ipc-contract.ts`, `src/server/ipc.ts`: channels `renameSavedRequestFolder` and `deleteSavedRequestFolder`.
- `src/renderer/app.tsx`:
  - Rename and Delete on each folder heading.
  - Delete opens an in-app confirmation: "Delete folder X and its N saved requests?". With N = 0 it reads "Delete folder X?".
  - If the open form is linked to a deleted request, it becomes unlinked, as after a single delete (`app.tsx:614`).
- Tests:
  - `saved-request-store.int.test.ts`:
    - Rename; rename to a duplicate is refused.
    - Delete removes exactly the folder's saved requests: requests in another folder or in none remain.
    - Delete leaves `sends` and `completions` counts unchanged.
    - Deleting an unknown id returns `deleted: false`.
  - `e2e/saved-requests.spec.ts`: rename a folder. Delete a folder holding two requests: the dialog says 2, Cancel keeps them, and Delete removes them while a request outside the folder stays.

**Verification:**

```
$ npx vitest run --project integration src/core/saved-request-store.int.test.ts
$ npm run test:e2e -- e2e/saved-requests.spec.ts
$ npm run typecheck && npm run lint
```

Red runs (standing rule):
- With `deleteFolder` deleting by a filter that omits `folderId` (`{}`), the "requests outside the folder remain" case fails.
- With Delete calling the operation directly, without the confirmation, the e2e "Cancel keeps them" step fails: the two requests are gone.

**Done when:**
- Deleting a folder removes exactly its saved requests and no call.
- The confirmation names the count and Cancel changes nothing.
- Both red runs are recorded.

**Executor:** lz-tdd. The deletion boundary is the risk: a filter too broad, as T1.7 describes for calls. It is specified by a test before the code.

### Phase 3 — History's "Folder" facet

**Changes:**
- `src/core/call-store.ts`:
  - `SearchQuery` gains `folderIds?: string[]`, where `''` means no folder.
  - `searchCalls` takes `folderOf: (savedRequestId: string) => { id: string; name: string } | null`.
  - `CallFacts` gains `folderId`: `''` when the call has no saved request, when its saved request is gone, or when the request is in no folder.
  - `matches()` gains the `within(query.folderIds, f.folderId)` clause.
  - The new facet `folder` is labelled with the folder name, or "No folder".
- `src/server/ipc.ts` (`searchCalls` handler, `:742-753`): builds `folderOf` from `listFolders()` and a `{ _id, folderId }` projection of saved requests.
- `src/shared/ipc-contract.ts`: `SearchQuerySchema` gains `folderIds: IdList`, and `facets` gains `folder`.
- `src/renderer/app.tsx`: `Filters`, `NO_FILTERS` and `hasFilters` (`:3880-3905`), and the request mapping (`:3917`). Plus a "Folder" facet section and chip next to "Saved request" (`:4057`).
- Tests:
  - `src/core/search.int.test.ts`:
    - Calls from requests in folder A, in folder B, in no folder, from a deleted request, and with no saved request.
    - `folderIds: [A]` returns only the A calls.
    - `['']` returns the no-folder calls.
    - The facet counts per folder exclude the folder facet's own selection, as the others do.
    - Moving a request from A to B moves its past calls in the result (the current-folder rule).
  - `e2e/search.spec.ts`: choose Folder A in the facets and the results show only calls from A's requests.

**Verification:**

```
$ npx vitest run --project integration src/core/search.int.test.ts
$ npm run test:e2e -- e2e/search.spec.ts
$ npm run typecheck && npm run lint
```

Red runs (standing rule):
- With `folderId` taken from a value fixed at the first search instead of `folderOf`, the "moving a request moves its past calls" case fails.
- With `folderIds` left out of the request mapping (`app.tsx:3917`), the e2e scenario fails: the results still show calls outside Folder A.

**Done when:**
- The folder facet filters and counts as specified.
- Combined with "Saved request", it narrows further.
- Both red runs are recorded.

**Executor:** lz-tdd. This is T2.3 ("a history filter returns the wrong set of calls"), at the integration layer.

### Phase 4 — documents match what runs

**Changes:**
- `context/foundation/prd.md:79` reads "Saved (folders, ADR 0004)".
- The `saved-request-store.ts` header and the `SavedRequestList` comment (`app.tsx:1863`) cite ADR 0004.
- `test-strategy.md`:
  - The T2.3 coverage cell names `search.int.test.ts`, including the folder facet, so it no longer reads "gap".
  - A new Tier 1 row: "Deleting a folder removes saved requests outside it, or removes a call". Layer integration, covered by `saved-request-store.int.test.ts` (phase 2). T1.7 is about call records and is not stretched to cover saved requests. The row number is the next free T1 number.
  - A `revised:` line is added (standing rule, 2026-11-30).
- `roadmap.md`: one row for this change under the current milestone section, in the table's format.

**Verification:**

```
$ grep -rn "flat list" src/ context/foundation/prd.md
expected: no line describing current behaviour (ADR 0001 itself and archive records are history and stay)
$ grep -n "^| T2.3" context/foundation/test-strategy.md
expected: cites search.int.test.ts and the folder facet, not "gap"
$ grep -n "folder" context/foundation/test-strategy.md
expected: the new Tier 1 row for folder deletion, citing saved-request-store.int.test.ts
$ npm run lint
```

**Done when:** the greps match the expectations and lint passes.

**Executor:** lz-build. Documentation only.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| Folder delete removes saved requests outside the folder | Low | Saved requests lost (no Undo) | Phase 2 tests the boundary first and records it red with a too-broad filter. The confirmation names the count |
| A saved request filed under a deleted folder disappears from the list | Low | The request cannot be found | A dangling `folderId` reads as "No folder" (phase 1 test) |
| The facet counts disagree with the results after a request is moved | Medium | A misleading count | Counts and results come from the same `CallFacts` in one pass, as for every facet. The phase 3 move case covers it |
| The UI diverges from the Pencil design, which could not be read | Medium | Visual rework later | Stated in Out of scope. Re-check when pen.dev access returns |

## For the reviewer

- **Weakest link: phase 2's delete-with-contents with no Undo.** The author chose "Delete them too". The confirmation naming the count is the only guard. Check that the confirmation is enough for an irreversible action, given that call delete has an 8 s Undo.
- **Folder names are unique** (author, 2026-11-30). That differs from environments and saved requests, whose names may repeat. The reason is in phase 1.
- **Rename is in phase 2 although the intent only says "create".** It is included because, without it, a mistyped folder name can only be fixed by moving every request out, or by deleting the folder with its contents. Cut it if unwanted.
- **The save-bar select is the only way to move a request.** Moving means open, choose a folder, Save. Check that this is acceptable.
- **`folderOf` crosses from `ipc.ts` into `searchCalls`.** Check that `call-store.ts` still imports nothing from the saved-request store.

## References

- `context/foundation/decisions/0004-saved-requests-are-organised-in-one-level-of-folders.md`: one level, at most one folder per request, calls reach folders through `savedRequestId`.
- `context/changes/saved-request-folders/frame.md`: "template" = saved request; "By saved request" exists; the folder filter is the new History capability.
- `context/changes/saved-request-folders/research.md`: strict schemas, the facet pattern, link clearing.
- `src/core/call-store.ts:311-381`: the facet pattern. `:420-431`: the sweep treats saved requests' files as referenced.
- `src/core/saved-request-store.ts:64-76,188-255`: document schema and operations.
- `src/renderer/app.tsx:1814,1865,3880-3920,4057`: save bar, list, filters, facet section.
- `context/archive/history-grouping/record.md`: grouping and facets run over all calls, in the store.
- `context/archive/delete-with-undo/record.md`: the deletion-boundary precedent (T1.7) and the in-app Undo pattern.
