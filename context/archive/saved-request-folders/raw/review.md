---
change_id: saved-request-folders
produced-by: lz-review
verdict: merge
created: 2026-11-30
updated: 2026-12-02
reviewed: merge-base 4baca89 (origin/main) + working tree on branch saved-request-folders, 14 files outside context/; 4 phases, all done; plan.md revision 2
delegated-to: /code-review, five passes (CR1–CR10, R1–R10, S1–S10, T1–T9, U1–U10). U-fixes not yet reviewed; the author chose to stop further passes after them
revision: 4 (fourth pass, after S1–S10, T1–T9 and U1–U10 were triaged and the fix-now items built)
---

# Review: Folders for saved requests, and History filtered by folder

## Verdict

**merge**. No finding is open:
- F5 is closed: T1.10's coverage cell names the concurrent-change cases under the simplified delete (2026-12-01).
- F6 is closed: the third pass ran on the final code.
- S1–S10, T1–T9 and U1–U10 are each fixed, accepted with a reason, or disputed against ADR 0004 (U4).
- F7 (below) is accepted: the U3, U5, U6 and U8 fixes have no `/code-review` pass of their own, by the author's choice.

Every divergence from plan.md is recorded in progress.md.

This review ran in the same session that planned, executed and fixed the change, so the reviewer had already judged the work it was reviewing. Weigh the scores accordingly.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does **not** cover general code correctness: logic errors, edge cases, efficiency, idiom.

General correctness was reviewed by `/code-review` in five passes:
- after the F1/F2 fixes (CR1–CR10);
- after the CR fixes (R1–R10);
- after the R fixes (S1–S10);
- after the S fixes (T1–T9);
- after the T fixes (U1–U10).

The U3, U5, U6 and U8 fixes have not been through `/code-review` (F7, accepted).

The UI was not checked against the Pencil design: the pen.dev MCP limit blocked reading it (plan.md, Out of scope).

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | Every divergence is recorded in progress.md. The code-review rounds took the change past plan.md in recorded ways: a unique index, `get`'s `folderId`, `listing()`/`folderOfSavedRequests()`, test hooks, `src/core/folder.ts`, Save sending a folder only when chosen, and the select following moves made elsewhere. One recorded reversal: the CR4/R2 race handling was removed ("Simplify", 2026-12-01), and late or racing saves now read as in no folder. No scope creep: all are inside change.md's boundary. |
| Convention compliance | 5/5 | ADR 0004 holds: one level, at most one folder, calls reach folders through `savedRequestId`, sends unchanged. U4 was disputed on ADR 0004's own wording, not changed. ADR 0003 holds: named, zod-validated operations, no new route. Strict schemas are changed with their writers. Core still imports nothing from `src/shared/`. |
| Lessons compliance | 5/5 | "Show each test red with the behaviour it protects removed": every S, T and U fix with a behaviour has a recorded red at its assertion. Two first reds that stopped on "element not found" (S4, T4) were reworked and recorded. S5, T7 and U8 are refactors, guarded by existing tests (shown red for S5). U3 states that it has no red run and why. "Update a test-strategy row's coverage cell in the change that adds the coverage": T1.10 (F5) and T2.3 (S4, T4) were updated. T1, T2 and U5 concern which folder a save files into, which no row lists. |
| Verification completeness | 5/5 | 4 of 4 phases `done` with command output; the last section per phase is authoritative. Latest full run (2026-12-02): unit 437, integration 449, e2e 126, typecheck and lint clean. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Phase 1 touches store, contract, ipc, app.tsx, tests | Also `src/renderer/api.ts`, `src/index.css`, `src/server/http.int.test.ts` | yes (phase 1) | decision |
| UI layout left open | Headings only once a folder exists; "No folder" hidden while empty; inline "New folder" field | yes (phase 1) | decision |
| Duplicate-name rule tested in the store | Also checked at the UI in e2e | yes (phase 1) | decision |
| Phase 2 e2e red: delete without confirmation makes "Cancel keeps them" fail | The scenario asserts that pressing Delete folder deletes nothing; the planned mutation fails there | yes (phase 2) | decision |
| Phase 3 files | Also `src/shared/wire-codec.test.ts` (contract fixture gains `facets.folder`) | yes (phase 3) | decision |
| Red run "folder fixed at the first search" | Implemented as a module-level cache in `factsOf` | yes (phase 3) | decision |
| `ipc.ts` builds `folderOf` from `listFolders()` and a `{ _id, folderId }` projection | Built from `listFolders()` and `list()`, the full listing that already applies the missing-folder rule | **no** | F3, accepted |
| Phase 4: a roadmap row for this change | Not added: the roadmap has no rows for any change after M2 | yes (phase 4) | decision |
| Phase 4: the T2.3 coverage cell | Also the T2.3 risk text (folder, status) and the stale "Known gaps" line | yes (phase 4) | decision |
| Race handling from CR4 and R2: a save into a folder deleted meanwhile is refused; a second sweep in `deleteFolder` | Removed. Such saves succeed and read as in no folder; late arrivals survive through the gone-folder read rule | yes (phase 2, 2026-12-01) | decision ("Simplify") |
| S6 message names Delete | Names Rename; rename works while stored names clash (T3) | yes (phase 2, 2026-12-02) | decision |
| T4 e2e moves the request through the form | Through the operation: the results view replaces the form during a search | yes (phase 3, 2026-12-02) | decision |

The diff-vs-plan script reports phase 4 as `in-progress`. It reads the first ledger section, which is lz-tdd's routing entry. The last section is authoritative and reads `done`.

## Findings

### F1 — The folder-name rules were never shown red at an assertion

- **Severity:** major
- **Disposition:** fix now, **closed**
- **Because:** progress.md (Phase 1 and Phase 2, last sections) records three mutations: blank check, case-insensitive comparison, and rename's own-name exclusion. Each fails at an assertion and is restored.

### F2 — Saving into a folder deleted meanwhile has no test

- **Severity:** minor
- **Disposition:** fix now, **closed**
- **Because:** the e2e step "saving into a folder deleted meanwhile…" fails with the reset removed (Expected 0, Received 1) and passes restored. progress.md, Phase 1, last section.

### F3 — The folder lookup uses the full listing, not the planned projection

- **Severity:** minor
- **Disposition:** accept (author, 2026-11-30). This is superseded by CR6/CR7, which replace the lookup with one store method.
- **Because:** recorded drift; the replacement goes through CR6/CR7.

### F4 — General correctness has not been reviewed

- **Severity:** major
- **Disposition:** fix now, **closed**: `/code-review` ran (CR1–CR10).

### CR1–CR10 — first `/code-review` findings

All fixed, **closed** (author: "Fix all 10"). Evidence: progress.md, the Phase 1–3 sections dated 2026-11-30 after "code-review fixes". Two of the fixes introduced defects that the second pass found (R1, R2).

| # | Where | Finding | Severity |
|---|---|---|---|
| CR1 | `src/renderer/app.tsx` `openSaved` / `saveForm` | The form's folder comes from the cached list, and every Save sends it back, so a folder changed elsewhere is silently reverted. `get()` does not return `folderId`. | major |
| CR2 | `src/server/ipc.ts` `listSavedRequests` | `list()` and `listFolders()` are separate reads. A folder deleted between them leaves a listing whose `folderId` is in no returned folder, and the request disappears from every group. | major |
| CR3 | `src/core/saved-request-store.ts` `createFolder` / `renameFolder` | Uniqueness is read-then-insert with no unique index, and "Add folder" stays enabled while in flight. A quick double Enter can store two folders with the same name. | major |
| CR4 | `saved-request-store.ts` `deleteFolder` | Not atomic against a concurrent save filing into the folder. That request survives the delete with a dangling `folderId`, against what the confirmation said. | minor |
| CR5 | `saved-request-store.ts` `renameFolder` | The name clash is checked before existence, so renaming a deleted folder reports "already exists". | minor |
| CR6 | `src/server/ipc.ts` `searchCalls` handler | Each search reads the folder collection twice and loads every saved request. | minor |
| CR7 | `src/server/ipc.ts` `searchCalls` handler | The handler repeats the missing-folder rule that `list()` already applies. | minor |
| CR8 | `src/core/call-store.ts` `FolderRef` | Duplicates the folder shape in `saved-request-store.ts` and `ipc-contract.ts`. | minor |
| CR9 | `src/server/ipc.ts` create handler vs `ipc-contract.ts` rename schema | The folder-name limit is defined in two places. | minor |
| CR10 | `src/renderer/app.tsx` `folderError` | A folder error stays after Cancel and appears to refer to the next action. | minor |

The fixes go through `/lz-build`. CR1–CR5 change behaviour and need red runs under the standing rule. CR3 adds a unique index (a schema-level change to the `savedRequestFolders` collection) and CR1 changes `GetSavedRequestResult`. Both go beyond plan.md and are recorded as decisions.

### R1–R10 — second `/code-review` findings

- **Severity:** two defects in the CR fixes (R1: a fallback to "No folder" sent as a choice, unfiling a request; R2: a folder delete's second pass deleted a request being moved in), plus 8 minor findings.
- **Disposition:** fix now (author ran `/lz-build`), **closed**. Evidence: progress.md, the Phase 1–3 sections dated 2026-12-01.
  - Each behaviour fix fails at an assertion when removed.
  - R10 is kept with a stated reason.
  - R6 (latency) and R9 (types) have no observable behaviour.

### F5 — test-strategy T1.10 does not name the concurrency cases

- **Severity:** major
- **Where:** `context/foundation/test-strategy.md:41` (T1.10 coverage cell)
- **Category:** lessons
- **Finding:** T1.10 cites `saved-request-store.int.test.ts` "renaming and deleting folders" and the e2e confirmation. The cases added since are not named:
  - a save racing a folder delete (CR4);
  - a request filed between the delete's steps (CR4);
  - an existing request moved in mid-delete surviving unfiled (R2);
  - the stale linked form after a folder delete (R7, e2e).

  The standing rule requires the row to name added coverage in the same change.
- **Disposition:** fix now
- **Because:** standing rule "Update a test-strategy row's coverage cell in the change that adds the coverage". A one-cell edit.

### F6 — the R1–R10 fixes have not been reviewed by `/code-review`

- **Severity:** major
- **Where:** the R-fix diff: `saved-request-store.ts` (index per `Db`, no pre-check, `updateMany` second pass), `call-store.ts` / `ipc.ts` (promise `folderOf`), `app.tsx` (`refreshSaved` updater, `deleteFolder`, `openSaved`)
- **Category:** verification
- **Finding:** Each `/code-review` pass so far has found defects in the previous round's fixes (R1, R2). The latest fixes have had none.
- **Disposition:** fix now (author, 2026-12-01: "Run it")
- **Because:** run `/code-review` on the final code and triage what it finds.

### F6 status — closed (2026-12-01)

The third `/code-review` ran on the final code and reported S1–S10, below.

### S1–S10 — third `/code-review` findings

Three of the ten concern two tabs changing folders at once. Each earlier round of race fixes produced new cases (CR4 → R2 → S1, S2). The author chose to **simplify** (2026-12-01): drop the post-write rechecks and the second sweep in `deleteFolder`. A request saved into a folder that another tab deletes at that moment reads as "No folder", under the rule already applied everywhere. This removes CR4's and R2's added behaviour. It is a decision drift, to be recorded when built.

| # | Where | Finding | Disposition |
|---|---|---|---|
| S1 | `saved-request-store.ts` `create` | The post-insert recheck deletes a request that `deleteFolder`'s second pass kept unfiled. | fix now, by removing the recheck (simplify) |
| S2 | `saved-request-store.ts` `update` | Reports failure after the content write succeeded, and the edit appears lost. | fix now, by removing the recheck (simplify) |
| S3 | `saved-request-store.ts` `deleteFolder` | Deletes what is in the folder when it runs, which can exceed the count the confirmation showed if another tab moved requests in. | accept: single user, and the count comes from this tab's list |
| S4 | `app.tsx` search effect | Folder create, rename, delete and request moves do not re-run an active search, so the Folder facet and results go stale. | fix now |
| S5 | `app.tsx` `refreshSaved` | `setFolderChosen` is called inside the `setFormFolderId` updater: a side effect in a state updater. | fix now |
| S6 | `saved-request-store.ts` `ensureNameIndex` | If the index cannot be built (existing case-duplicates), every folder write returns a raw Mongo error. | fix now: a clear message |
| S7 | `call-store.ts` folder facet | Options come in first-seen order rather than by name with "No folder" last. | fix now |
| S8 | `app.tsx` rename form | No in-flight guard, unlike create, so a double Enter sends two renames. | fix now |
| S9 | `call-store.ts` / `ipc.ts` | `folderOf` is a function-or-promise union. | fix now: pass `Promise<Map>` |
| S10 | `saved-request-store.ts` `get`, `create`, `update` | Extra folder-existence reads per open and save. | accept: single-user volumes. Removing the post-write rechecks (simplify) also removes the second read on save |

F5 (T1.10 coverage cell) stays open. Its wording follows the simplified delete semantics.

S1, S2 and S4–S9 and F5 were built on 2026-12-01 (`progress.md`).

### T1–T9 — fourth `/code-review` findings (2026-12-02)

The fourth pass ran on the code with the S fixes applied. T3 was introduced by the S6 fix: its message pointed to the one remedy that deletes saved requests. The author's decision: "Do as you said, fix 1-5 and 7".

| # | Where | Finding | Disposition |
|---|---|---|---|
| T1 | `app.tsx` `saveForm` | A Folder change made while a Save is in flight is discarded: the successful save sets `folderChosen` to false, and the next Save keeps the old folder. | fix now |
| T2 | `app.tsx` `refreshSaved` | For a linked request, the Folder select is not updated when the list shows the request moved elsewhere. | fix now |
| T3 | `saved-request-store.ts` `renameFolder` | With case-duplicate folders, rename is refused as well. The S6 message names Delete, which deletes the folder's saved requests. | fix now: rename works without the index, and the message names Rename |
| T4 | `app.tsx` filter chip | The Folder chip reads "Deleted folder" when the facet has no option for the folder, while the folder exists. | fix now: look the name up in `folders` |
| T5 | `app.tsx` `folderKey` | Serialised on every render. | fix now: `useMemo` |
| T6 | `saved-request-store.ts` | The gone-folder rule is applied in `listing`, `folderOfSavedRequests` and `get`. | accept: each is pinned by a test (CR1, CR2, CR6/CR7) |
| T7 | `saved-request-store.ts` `deleteFolder` | Repeats the existence query instead of calling `folderExists`. | fix now |
| T8 | `ipc.ts` search | Each search reads the folders and the filed saved requests. | accept: two small queries for a single user, and a cache would need invalidation on every write |
| T9 | `saved-request-store.ts` hooks | Test seams are part of the production store's API. | accept: chosen with CR2/CR4; no effect when unset |

T1–T5 and T7 were built on 2026-12-02 (`progress.md`).

### U1–U10 — fifth `/code-review` findings (2026-12-02)

The author's decision: "Do as you said, fix 3, 5, 6 and 8". No further `/code-review` pass follows these fixes; the findings have narrowed to one display gap, one crash guard and tidy-ups.

| # | Where | Finding | Disposition |
|---|---|---|---|
| U1 | `saved-request-store.ts` `nameIndexes` | The cache does not notice a collection dropped while the server runs. | accept: needs an admin drop on a running local server; a restart rebuilds the index |
| U2 | `saved-request-store.ts` `renameFolder` fallback | Read-then-write race between two tabs. | accept: runs only while stored names already clash (recovery state), single user |
| U3 | `ipc.ts` search | The folder read can reject with no handler if the call scan fails first. | fix now |
| U4 | `call-store.ts` folder facet | "No folder" includes calls with no saved request. | dispute: ADR 0004, "Calls without a saved-request link are in no folder"; pinned by a test. "Saved request: none" separates them |
| U5 | `app.tsx` `refreshSaved` | After a failed Save into a deleted folder, the select shows "No folder" while the request stays in its folder. | fix now: show the listed folder |
| U6 | `app.tsx` rename input | Typing does not clear a stale rename error. | fix now |
| U7 | `saved-request-store.ts` `list` | Reads folders and discards them; only tests call it. | accept: negligible |
| U8 | `saved-request-store.ts` `renameFolder` | The update is written in two branches. | fix now |
| U9 | `saved-request-store.ts` hooks | Same as T9. | accept (T9) |
| U10 | `app.tsx` folder actions | Three similar blocks. | accept: no behaviour change; refactors in fix rounds have introduced defects before |

### F5 status — closed (2026-12-01)

T1.10's cell names R2, S1/S2 with their red runs, and S3 as accepted (`test-strategy.md`, `revised: 2026-12-01`).

### F7 — the U-fixes have no `/code-review` pass of their own

- **Severity:** minor
- **Evidence:** progress.md, phase 2 (2026-12-02, U fixes): "The author chose to run no further `/code-review` pass after these fixes."
- **Context:** two of five passes found defects introduced by the previous round's fixes (R1/R2 from CR fixes; T3 from the S6 fix). The U fixes are four small edits: a select fallback, an error clear, a promise guard, and a rename refactor. U5 and U6 have reds; U8 is covered by the T3 and rename tests; U3 is checked by reading only.
- **Disposition:** accept — the author's decision. The findings narrowed across the last two passes to one display gap and tidy-ups.

## Lessons candidates

- **A fix introduced a defect a later pass found, a second time.** T3: the S6 fix's message named Delete as the remedy, and Delete also deletes the folder's saved requests. With R1/R2, this is the second incident in this change of a fix round introducing a defect that only a pass on the fixed code found. This strengthens the first candidate below.
- **Code review of the final code caught defects that the earlier fixes introduced.** The observation "Code review found what plans, tests and lz-review did not" (2026-11-07) names this as the incident that would justify a rule: "If one appears, that is the incident for a rule requiring a pass on the final code." In this change, the second `/code-review` found two defects (R1, R2) introduced by the fixes for the first. Candidate for promotion: a code-review pass on the code as it will merge, after the last round of fixes.
- **A test whose assertion holds whether or not the behaviour exists.** The first F2 step asserted the select reads "No folder". A `<select>` whose value matches no option shows its first option, so the DOM value was `''` with the reset removed too. Same family as the standing rule "Show each test red…", which is what caught it.
- **A first red run that stops at "not a function" was taken as the red step for every case in a test-first phase.** The standing rule excludes such runs, and phases 1 and 2 needed separate mutation runs for the rules the plan named. The rules it did not name (F1) got none. This may sharpen the existing standing rule: in a test-first phase, list which tests got a behaviour-level red and which only failed because the function did not exist yet. First occurrence of this form.
- **Two full e2e runs failed under a load average of about 11**, each in a different spec outside the change, with run times of 6–7 minutes against 1.6. First recorded occurrence. It may generalise to any e2e run on a loaded machine.

## For the archive record

- A call's folder is its saved request's folder **now**, computed per search (author, 2026-11-30). Moving a saved request moves its past calls in the History filter. Sends record nothing new.
- Deleting a folder deletes its saved requests (author: "Delete them too"), with no Undo. The in-app confirmation names the count and is the only guard. Calls and body files are untouched; the orphan sweep removes the files later.
- A `folderId` whose folder is gone reads as "No folder" everywhere, which also covers a crash between the two steps of a folder delete.
- Folder names are unique ignoring case (author), unlike environments and saved requests, because a heading and a filter option show only the name.
