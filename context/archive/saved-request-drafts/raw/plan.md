---
change_id: saved-request-drafts
status: draft
produced-by: lz-plan
created: 2026-12-13
updated: 2026-12-13
revised: 2026-12-13 — plan review: the startup reopen yields to a form replaced before its answer (scenario (h))
inputs: [change.md, author answers 2026-12-13]
---

# Plan: Keep unsaved edits of each saved request across switching and reloads

## Approach

The server keeps one draft per saved request in a `drafts` collection, written through the saved-request store so the
body is stored the way a saved request's is (`storedRequest` / `loadedBody`, inline up to 1 MiB, the `bodies` bucket
beyond: `src/core/saved-request-store.ts:1-5`). A draft holds the name, the request in the shape Save sends
(`requestOf(form)`) and the folder choice. The saved request that is open is a setting in the `settings` collection,
as the active environment is (`src/core/environment-store.ts:103-118`). AGENTS.md puts storage in the server only, so
nothing is kept in the browser.

The renderer writes the draft while the form is linked and "Unsaved changes" is not empty, debounced, and removes it
when the form matches the saved request again. Draft writes go through one promise chain (the pattern of
`choiceSaves`), so Save, Save as new and Discard wait for a pending write and a late write cannot re-create a draft
that a Save removed. Leaving the form (an open, New, a template, an Edit) flushes a pending write first.

`getSavedRequest` answers with the draft beside the stored request, so an open is one round trip: the form loads the
draft and the baseline stays the stored request, so "Unsaved changes" names what the draft changed. At startup, once
the database is up, the open saved request is opened again.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Drafts in the browser's `localStorage` | AGENTS.md: storage lives in the server only. Also capped near 5 MB and blind to file parts. |
| A draft only in memory, per tab | Lost on reload; the author asked for both switching and reloads. |
| Save the saved request itself on every change (autosave) | Removes the "Unsaved changes" state and Save; a call sent mid-edit would already be linked to an edited request. |
| The open request in the URL hash | Survives a reload only, not a new tab from the bookmark; the active environment already sets the pattern of a server setting. |
| A separate `getDraft` operation | A second round trip per open, and a window where the stored request shows before the draft. |

## Out of scope

- Drafts for unlinked forms (change boundary).
- Several tabs editing the same saved request: the last write wins.
- A list of which saved requests have drafts in the sidebar.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | `storedRequest`/`loadedBody` in `saved-request-store.ts` store any `RequestForm` body that Save accepts, files included. | Phase 1 needs its own body storage. | yes — verified by reading: `create`/`update` call `storedRequest(input.request)` and `get` calls `loadedBody`. |
| A2 | The form's state after an open is fully given by `form`, `savedName`, `formFolderId`, `folderChosen`, `formLink`, `baseline` (`openSaved`, `src/renderer/app.tsx`). | A restored draft would miss a part of the form. | yes — verified by reading `openSaved`. |
| A3 | Picked files that Save would drop (`noFilePicked`) are dropped from the draft as well. | A draft would hold a part Save cannot store. | no |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The server stores, returns and removes a saved request's draft, and keeps which saved request is open | `src/core/saved-request-store.ts`, `src/shared/ipc-contract.ts`, `src/server/ipc.ts`, `src/renderer/api.ts`, `src/core/saved-request-store.int.test.ts`, `src/server/ipc.int.test.ts`, `src/server/http.int.test.ts` | lz-tdd | `npm run test:integration` |
| 2 | Switching away from an edited saved request and back restores the edits; Save, Discard and typing back remove the draft | `src/renderer/app.tsx`, `src/renderer/request/save-bar.tsx`, `e2e/saved-request-drafts.spec.ts` | lz-e2e | `npx playwright test e2e/saved-request-drafts.spec.ts --repeat-each=3` |
| 3 | A reload opens the saved request that was open, with its draft | `src/renderer/app.tsx`, `e2e/saved-request-drafts.spec.ts`, `context/foundation/test-strategy.md` | lz-e2e | same, then the full gates and `/code-review` |

### Phase 1 — server drafts and the open saved request

**Changes:** `saved-request-store.ts`: `saveDraft(id, { name, request, folderId? })` (upsert into `drafts`, body via
`storedRequest`; refused when the saved request does not exist), `deleteDraft(id)`, `get` returns `draft` (loaded via
`loadedBody`) or `null`; `update` and `delete` remove the draft; `deleteFolder` removes the drafts of the requests it
deletes; `getOpen()` / `setOpen(id | null)` in `settings` (`_id: 'open-saved-request'`), `getOpen` answering `null`
for a deleted request. Contract: `saveSavedRequestDraft`, `deleteSavedRequestDraft`, `getOpenSavedRequest`,
`setOpenSavedRequest`; `GetSavedRequestResult.savedRequest.draft` (nullable). `http.int.test.ts` all-operations entries.

**Verification:**

```
$ npm run test:integration
expected: a draft saved and read back (name, request, folder, a body over 1 MiB); deleted by deleteDraft, by Save over
the request, by deleting the request and by deleting its folder; refused for an unknown request; the open setting set,
read, and null after the request is deleted; sends and completions unchanged (T1.1); refusals of bad input. Each guard
shown red (rules 3, 9).
```

**Done when:** integration passes with those cases; typecheck clean.

**Executor:** lz-tdd — store behaviour, specifiable first (T1.10's layer for saved-request storage).

### Phase 2 — drafts while switching

**Changes:** `app.tsx`: a debounced draft write (about 400 ms) while `formLink` is set and the unsaved parts are not
empty; a delete when they become empty; a `draftWrites` promise chain; flush before every form replacement
(`openSaved`, `newForm`, `openTemplate`, `editCall`); `openSaved` loads `savedRequest.draft` into the form, name and
folder when present; Save and Save as new wait for the chain (the server removes the draft on Save over; Save as new
deletes the original's draft). `save-bar.tsx`: "Discard changes" beside "Unsaved changes", which deletes the draft and
reloads the stored request into the form.

**Verification:** `e2e/saved-request-drafts.spec.ts`: (a) edit A's URL, a header and the name, open B, open A: the
edits are back and "Unsaved changes" names them; (b) after Save, switching away and back shows no unsaved changes; (c)
Discard restores the stored request and switching back shows no draft; (d) typing the value back removes the draft;
(e) a draft write held (`stubOperation`) while Save is pressed does not leave a draft after the save. Each guard shown
red.

**Done when:** the spec passes three times; guards shown red.

**Executor:** lz-e2e — UI state and write order (T2.10).

### Phase 3 — reload

**Changes:** `app.tsx`: `openSaved` sets the open setting; New, a template open, an Edit and deleting the open request
set it to null; once the status is first `up`, `getOpenSavedRequest` opens it — only if the form was not replaced
since the page loaded (`formIdentity` unchanged), so a click made before the answer wins (plan review).

**Verification:** (f) edit A, reload the page: A is open with its edits and "Unsaved changes"; (g) after New, a reload
opens nothing; (h) a saved request opened while the startup answer is held stays open when the answer arrives. Full gates; `test-strategy.md` row updated (rule 4); `/code-review` (rule 5).

**Done when:** spec × 3, guards red, gates clean, review run.

**Executor:** lz-e2e.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A late draft write re-creates a draft after Save | medium | medium | One write chain; Save awaits it; scenario (e) |
| An open's draft replaces what the user typed during the open | low | medium | The existing open guards (`latestSavedOpen`, `formIdentity`) apply to the draft as to the request |
| Draft writes for a large body on every keystroke | medium | low | Debounce; only while unsaved changes exist |

## For the reviewer

- The debounce flush on leave: every path that replaces the form must flush first, or the last keystrokes are lost.
- The baseline after a draft open stays the stored request; Save as new from a draft.

## References

- `src/core/saved-request-store.ts:416-500` — `get`, `create`, `update`, `delete`.
- `src/core/environment-store.ts:92-118` — settings pattern.
- `src/renderer/app.tsx` `openSaved`, `saveForm`, `newForm`, `openTemplate`, `editCall`.
- `src/renderer/request/form-state.ts:13,134` — `requestOf`, `changedParts`.
