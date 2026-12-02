---
change_id: saved-request-folders
title: Folders for saved requests, and History filtered by template or folder
produced-by: lz-archive
archived: 2026-12-02
change-opened: 2026-11-30
ticket: null
verdict: merge (five /code-review passes; the last fixes U3, U5, U6, U8 unreviewed by the author's choice)
outcome: shipped
branch: saved-request-folders, uncommitted at archive time (base 4baca89)
raw: raw/
---

## 1. What was built

Saved requests can be filed in folders the author creates, one level deep (ADR 0004, superseding ADR 0001's flat list):
- **Store:** a `savedRequestFolders` collection (`src/core/saved-request-store.ts`) and an optional `folderId` on each saved request. `src/core/folder.ts` holds the shared `Folder` shape.
- **Saved tab:** sections per folder, with "No folder" last. A "New folder" field, and Rename and "Delete folder" with an in-app confirmation naming the count.
- **Save bar:** a "Folder" select.
- **History:** search has a "Folder" facet and chip. A call's folder is its saved request's folder **now**, computed per search (`folderOfSavedRequests` → `searchCalls`). Sends record nothing new.

"Template" in the intent means a saved request (author). Filtering by one saved request already existed; the new History capability is the filter by folder.

**Differs from the plan** (all recorded in `raw/progress.md`):
- Save sends a folder for an existing request only when the select was changed, not always (CR1). The select follows a move made elsewhere (T2). A folder chosen during an in-flight Save is kept (T1).
- Folder-name uniqueness is enforced by a unique index with collation `{locale:'en', strength:2}`, not by a read-then-check (CR3, R4/R5). While stored names clash, rename falls back to a collation query (T3).
- `get` returns `folderId`. `listing()` reads folders once, then the requests (CR2). The search handler passes a `Promise<Map>` (S9).
- The store takes test hooks for interleavings (`afterFolderRead`, `afterFolderCheck`, `afterFolderRequestsDeleted`).
- An active search re-runs on folder changes (S4). Folder options are sorted by name, with "No folder" last (S7).
- No roadmap row: the roadmap has no rows for changes after M2.

## 2. Why this approach

Membership lives on the saved request, so filing, moving and unfiling is one field on one document. Folders are a collection of their own, so an empty folder exists and a rename touches one document. A `folderId` whose folder is gone reads as "No folder" everywhere (`get`, `listing`, `folderOfSavedRequests`). That single read rule covers:
- a crash between the two steps of a folder delete;
- a save racing a folder delete;
- a request moved into a folder while it is being deleted.

The History filter uses the current folder (author, 2026-11-30), so no send document changes. The filter covers every call already linked to a saved request. `call-store.ts` imports nothing from the saved-request store: `ipc.ts` builds the map and passes it in.

## 3. What was rejected

- **Folder recorded on each send (snapshot, like `environment`).** The author chose the current folder. A snapshot needs a field on the strict `SendDocSchema` and covers only later sends.
- **Folder as a name string on the saved request.** An empty folder could not exist, rename would rewrite every member, and a typo would make a second folder. Templates do this, but their directories are generated.
- **Folders embedded in the `settings` document.** `settings` holds app state, not user content.
- **Expanding a folder to saved-request ids in the renderer.** Facet counts need all calls, and only the server sees them.
- **A "Move to" control on each list row.** It would be a second way to file a request. The save-bar select is enough for a first version.
- **Deleting a folder moves its requests out, or only empty folders can be deleted.** Offered; the author chose "Delete them too".
- **Nested folders.** Offered with one level in ADR 0004; the author chose one level.
- **Imported templates and a template link on sends.** Templates open unlinked by an earlier decision (`prd.md:126`). A link would cover only later sends.
- **Race handling that refused or undid a save into a folder deleted meanwhile** (CR4), **and a second sweep in `deleteFolder`** (R2). Each round of it produced new cases: CR4 led to R1/R2, which led to S1/S2. The author chose "Simplify" (2026-12-01). Such saves now succeed and the request reads as in no folder.
- **Folder names that may repeat**, as environments and saved requests may. A folder heading and a facet option show only the name.
- **Separating "No folder" from "no saved request" in the facet** (U4). Disputed under ADR 0004: calls without a saved-request link are in no folder. "Saved request: none" separates them.

## 4. Surprises

- **Fix rounds introduced defects that only a later pass found, twice.** The CR4 fixes produced R1, a Save that unfiled a request, and R2, a delete that removed a request moved in late. The S6 fix's message told the user to delete one of two case-duplicate folders, and a delete takes the folder's saved requests with it (T3). This was promoted to a standing rule: "Run code review once more on the code that the last round of review fixes produced".
- **A `<select>` whose value matches no option shows its first option.** A test asserting "No folder" passed with the reset removed (F2). Logged as an observation.
- **A first red that stopped at "not a function"** was recorded as the red step for every case of the test-first phases. The folder-name rules got no behaviour-level red until review F1.
- **Two full e2e runs failed under a load average of about 11**, in specs outside the change. Each passed alone, and a third full run passed.
- **Two reds were reworked.** The S4 and T4 reds first stopped on "element not found". They were reordered to stop on the stale value. While a search is active, the results view replaces the request form, so the T4 test moves the request through the operation instead of the form.
- **The local data showed no need.** It had 8 calls, 1 saved request and 0 linked calls. The need rests on the author's report.

## 5. What still stands

- **Folder delete is irreversible.** It deletes the folder's saved requests with no Undo, and the in-app confirmation is the only guard. It deletes what is in the folder when it runs, which can exceed the confirmed count if another tab moved requests in (S3, accepted). Calls and body files are untouched; the orphan sweep removes the files later.
- **Load-bearing:** the gone-folder read rule (`listing`, `get`, `folderOfSavedRequests`; pinned by CR1, CR2, CR6/CR7, R2, S1/S2). A stored `folderId` can name a deleted folder; ids are random UUIDs and are never reused.
- **The unique index `name_case_insensitive`** is created once per `Db` handle (module-level `WeakMap`). It is not rebuilt if the collection is dropped while the server runs (U1, accepted). If stored names already clash, folder create is refused with "Rename one of them", and rename resolves it.
- **Not reviewed by `/code-review`:** the U3, U5, U6 and U8 fixes (review F7). U3, the `.catch` guard on the folder read in the search handler, was checked by reading only.
- **The UI was never checked against the Pencil design** (pen.dev MCP limit). Re-check when access returns.
- **If folders show wrong**, look first at `refreshSaved` in `app.tsx` (select reset and follow: S5, T2, U5), then at `listing()`.
- **Tests:**
  - `src/core/saved-request-store.int.test.ts`: "folders", "renaming and deleting folders", and "folders under concurrent changes".
  - `src/core/search.int.test.ts`: "searchCalls by folder".
  - `e2e/saved-requests.spec.ts` and `e2e/search.spec.ts`.
  - test-strategy rows T1.10 and T2.3.
- **Last full run (2026-12-02):** unit 437, integration 449, e2e 126, typecheck and lint clean.
