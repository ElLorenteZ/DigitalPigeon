---
produced-by: lz-roadmap
current-milestone: M3
updated: 2026-12-09
target: ~/Documents/digital-pigeon.pen
---

# Roadmap

Target: the Pencil design `~/Documents/digital-pigeon.pen` is the final state. Every milestone moves the app towards
it. The author's current instructions outrank this file (author, 2026-11-11).

| Design screen | Milestone |
|---|---|
| 01 Workspace — Send & Record (sidebar tabs, method/env/auth dropdowns, responses strip, logo) | M1, slices 6–7 (Templates tab: M2) |
| 02 Call Record — Preview, Replay, Export (Delete, env/auth chips, other responses) | M1, slices 6–8 |
| 03 System States (rows 1–2 shipped behaviour; row 3: import failed, empty filter result, delete with undo) | M1 slices 8–9; import failed: M2 |
| 04 History — Search, Filter, Resend | M1, slice 9 |
| 05 Templates — Import OpenAPI / WSDL | M2 |
| 06 Saved — Folders & Save (drawn 2026-12-04) | M3, slices 2 and 7 |
| 07 Request Editors — Query, Headers, Form, Multipart (drawn 2026-12-04) | M3, slice 3 |
| 08 Environments — Base addresses (drawn 2026-12-04) | M3, slice 6 |
| 09 History — By request, Status filter, Environment scope (drawn 2026-12-04) | M3, slices 4, 6 and 7 |
| 10 Edit & Resend — Editing a copy of a call (drawn 2026-12-04) | M3, slice 2 |
| 11 System States — Saved, Environments, Status (drawn 2026-12-04) | M3, in the slice that owns each state |

Behaviour for screens 01–05 shipped in M1 and M2; their layout and styling did not fully follow. Screens 06–11 draw
behaviour that shipped after M2 (saved-request folders, grouping, status filter, environment-aware history) and the
editors the earlier screens left out. M3 aligns the rendered screens with all eleven.

## Current: M3 — Screens aligned with the design

Cut on 2026-12-04 at the author's request ("Prepare a roadmap for aligning the screens with pen.dev - high level").
High level only: each slice is detailed by `lz-plan` in its own session. M1 and M2 stay open, waiting only on the
author's judgement; M3 does not depend on them closing.

**What is not in M3:** new behaviour. Each slice changes how an existing capability looks and is reached. Where the
design shows behaviour the app does not have, the slice lists it under "decisions" and does not build it until the
author decides. Recording, replay, storage and the wire stay untouched (`src/core/`, `src/server/`); a slice that
needs a change there is re-cut.

**Comparison, 2026-12-04.** Design read through the Pencil MCP; the app read from `src/renderer/app.tsx` (one
5,072-line file) and the e2e screenshots in `archive/*/raw/` (21–23 Nov). The live app was not opened (token URL).

| Area | Design | App today |
|---|---|---|
| Title bar | Environment pill (dot, name, base address) opening a menu: All environments, each environment, Manage environments… (01, 09) | Native `<select>` reading "All" plus a separate "Environments" button |
| Environments | Modal dialog: rows with name, base address, selected marker, Save per edited row, delete, Add row, notes (08) | Inline panel under the title bar |
| Save bar | One row above the request bar: folder picker, name, "Unsaved changes", New / Save as new / Save (06); unlinked marker when editing a copy (10) | Separate row of plain inputs and buttons (Name, Folder select, Save, Save as new, New) |
| Request bar | Method dropdown and URL in one field; base address dimmed, path bright, query violet; icon curl button; Send with icon (01) | Method select, plain URL input, "Copy as curl" text button |
| Request tabs | Body type picker on the tab row; body in a numbered, coloured editor (01) | Picker on its own "BODY" row; body is a textarea |
| Query / Headers / Form / Multipart | Name/value tables with remove ×, "Add …" links, refused header marked in its row; parts with Text/File switch and file chip (07) | Fieldsets of bare inputs with "Remove" / "Add" buttons |
| Response | Status pill, timer and size icons, Recorded chip with record id; chips with ×; tabs Body / Headers / Request as sent; Split by auth switch with auth key (01, 09) | Same data; no "Request as sent" tab in the workspace; no record id; plainer chips |
| Edit & resend | Banner "Editing a copy of call #…" with "Open the call"; response area "Not sent yet" (10) | Form fills unlinked with no banner |
| Call record | Breadcrumb only; Delete / Copy as curl / Edit & resend / Resend exactly with icons; chips for status, state, duration, sent time, env, auth; response column stacks headers then body (02) | "Back to the request" link and breadcrumb; Delete / Copy call as curl / Edit / Replay; sent time as a line; response column repeats status and uses tabs |
| History sidebar | Search with ⌘K hint, facet dropdowns, status combo with chips, By request / By day segment, group rows with count pills, expanded group (01, 09) | Search box with "Filters" button, status combo, group and day lists in plainer rows |
| Saved sidebar | Folder sections with chevrons, hover rename/delete, in-place delete confirmation, "New folder" field, empty state (06, 11) | Headings per folder with Rename / Delete buttons, list rows with Delete |
| Search results | Facet checkboxes with counts, chips, table, row actions on hover, masked auth labels with a sub-label (04) | Same structure; row actions always shown; auth label unmasked |
| Templates | Filter field, "Import OpenAPI / WSDL" and "Folder" buttons, tree with chevrons, source icons; import dialog with target directory picker (05) | Import button and tree without filter, chevrons or icons; dialog without target directory |
| System states | Cards in 03 and 11 | Most states exist as text lines and `role="alert"` paragraphs |

**Exit criteria** — observable:
- [ ] Each of screens 01, 02, 04–10 has a screenshot of the app, taken from an e2e run on the seeded test database,
  recorded beside the design in the slice's archive record, and the author has judged it aligned.
- [ ] Every state card in screens 03 and 11 has a matching app state, shown in an e2e scenario or a screenshot.
- [ ] The request body is edited in the numbered code editor, and sending it records the same bytes as the textarea
  did (`send.int.test.ts` T1.2/T1.3 cases unchanged and green).
- [ ] The full e2e suite passes, with no CSP violation recorded (`body-safety.spec.ts`).
- [ ] No M1 or M2 exit criterion regresses: the unit, integration and e2e gates are green at every merged slice.
- [ ] `src/renderer/app.tsx` no longer holds the components a slice changed: each slice moves what it touches into
  files under `src/renderer/`.

| # | Slice | Observable outcome | Screens | Status | Change |
|---|---|---|---|---|---|
| 1 | Body in the code editor | Typing a JSON or XML body happens in a numbered, coloured editor; the body type picker sits on the tab row; send, save, Edit and replay carry the same text as before | 01 | done 2026-12-05 (PR #18 merged) | `body-code-editor` |
| 2 | Request header: save bar, request bar, edit banner | One save bar (folder, name, unsaved marker, New / Save as new / Save), one request bar with the coloured URL and icon buttons; Edit of a call shows the "Editing a copy" banner and "Not sent yet"; a template opens with its source named | 01, 06, 10, 11 | done 2026-12-06 (PR #19 merged) | `request-header-bar` |
| 3 | Query, headers, form and multipart editors | Name/value tables and the parts editor look like screen 07; a refused header is marked in its own row. Also moves `RequestForm`, `BodyEditor`, `RowsEditor` and `PartsEditor` out of `app.tsx` together (left there by `body-code-editor`, review F4: moving them apart makes two files import each other) | 07 | done 2026-12-08 (PR #21 merged) | `request-editors` |
| 4 | Response panel | Response header, chips with ×, Body / Headers / Request as sent tabs, Split by auth switch and the "not in X" environment notice look like screens 01 and 09 | 01, 09, 11 | done 2026-12-09 (PR #22 merged) | `response-panel` |
| 5 | Call record | Screen 02's action row, chip row, other responses and stacked response column; one way back (breadcrumb) | 02 | done 2026-12-09 | `call-record` |
| 6 | Environment pill, menu and dialog | The title-bar pill opens the environment menu; "Manage environments…" opens the dialog of screen 08; the detected-environment state shows | 01, 08, 09, 11 | done 2026-12-09 | `environment-pill` |
| 7 | History and Saved sidebars | History: search, filters, status combo, By request / By day, group rows as screens 01 and 09. Saved: folder sections, in-place confirmation, New folder, empty state as screens 06 and 11 | 01, 06, 09, 11 | done 2026-12-09 | `history-sidebar`, `saved-sidebar` |
| 8 | Search results table | Screen 04: facets, chips, table with hover actions, masked auth labels | 04 | done 2026-12-09 | `search-results` |
| 9 | Templates tree and import dialog | Screen 05: filter, tree chevrons and icons, dialog layout | 05 | done 2026-12-09 | `templates-tree` |
| 10 | System states sweep | Each remaining card of screens 03 and 11 (database down or not configured, server unreachable, in flight, not recorded, empty results, delete with undo) matches its app state; status bar and toasts match | 03, 11 | done 2026-12-09 (follow-up: full e2e and red runs for review fixes) | `system-states` |

**Carried into later slices** (from `response-panel` code review, 2026-12-09):
- Slice 7, done 2026-12-09: History's group names use `authKey`, numbered when two read the same.
- Slice 10: a network-error response (ERR) has no "Request as sent" tab and no Recorded chip, also when picked from
  the strip (`CompletionView`'s error branch).

**Order rationale:**
- Slice 1 first because it is the only slice with a technical unknown: the form's text has to live in an editable
  Monaco model without changing what is sent (roadmap "Not ordered yet" item, from `workspace-shell` review F2).
  Slice 3b showed Monaco errors that only appeared inside this app's renderer; they should surface before the rest of
  the request area is rebuilt around the editor.
- Slices 2–4 next: the workspace is the screen in use most of the time, and slices 2 and 3 share the request form.
  Slice 2 before 3 because the tab row and save bar frame the editors.
- Slice 5 after 4: the call record reuses the response pieces slice 4 restyles.
- Slice 6 after the workspace: the pill and menu are independent, but the dialog replaces a panel that pushes the
  workspace down, and its e2e journeys (`environments.spec.ts`, `environment-history.spec.ts`) are easier to port once
  the workspace is stable.
- Slices 7–9 are independent sidebars and tables, ordered by use: History and Saved daily, search often, import rarely.
- Slice 10 last: most states change inside earlier slices; this one catches what is left and checks 03 and 11 as a
  whole.
- Each slice moves the components it changes out of `app.tsx`. A separate "split the file" slice would show nothing
  and is not cut.

**Decisions needed before the slice that needs them** (the design shows behaviour the app does not have):
- Slice 2: are keyboard shortcuts wanted? Not drawn on the request bar; screens 01 and 04 draw a ⌘K hint on search.
- Slice 3, decided 2026-12-07: a refused header is marked live while typing, from core's own checks; the multipart
  Text/File switch is built and discards the other kind's value or file. The Query notice ("Sent as the URL's query
  string, in this order: …") is deferred: it needs `withQuery` exported from `src/core`, outside M3's boundary.
- Slice 5, decided 2026-12-09 (agent, under the author's "don't ask" instruction): the breadcrumb replaces "Back to the
  request", as screen 02 draws.
- Slice 7: History's facet dropdowns (Method, Environment, Auth header) in the sidebar, as screen 01 draws, or keep
  the "Filters" button that opens search. And whether ⌘K focuses search.
- Slice 8, decided 2026-12-09 (agent, under the author's "don't ask" instruction): the auth facet's sub-label is
  dropped (no stored source); the design's column overlap is left in the drawing.
- Slice 9, decided 2026-12-09 (agent, under the author's "don't ask" instruction): the "Folder" button, the "Target
  directory" picker and the base-address option are not built (they need `src/core/`); the author decides whether to
  build them or remove them from screen 05.
- Before slice 8: screen 04's URL column overlaps the Environment column in the design; fix the design first.
- Any slice touching the status bar: the design reads "v0.1 · M1"; the app's version is `0.0.2-alfa`.

**Calibration:** `workspace-shell` (screens 01–02 shell, renderer only) took one day, most of it porting 43 e2e
journeys to the new structure, and its code review found 10 issues. Slices 7–9 of M1 took under a day each with 9–10
review findings each. Expect about one day per slice and one code-review pass each; slice 1 carries Monaco's unknowns
and may take two. e2e locators that use labels and roles are the main cost of every restyle: keep accessible names
stable where the design allows, and port the specs inside the slice that changes them.

## M1 — REST client that keeps every call (open: waits on the author's judgement)

Appetite: about 2 weeks, sized to replace Postman/Insomnia for REST work (`shape-notes.md`). Re-cut on 2026-11-11 to
the target design: slices 6–9 replace the former slices 6 (find calls) and 7 (delete and retention). The appetite is
exceeded by the re-cut; the author's instruction sets the target, not the appetite. Slice 5b (desktop to local web app)
was added on 2026-11-11 by the author's decision, ahead of slice 6.

**Exit criteria** — from `prd.md` Success criteria:
- [x] Sending the same unchanged request twice produces two call records, each with its own timestamp. *(slice 1: `call-store.int.test.ts`, `send.int.test.ts` T1.1, e2e journey shows two rows)*
- [x] A call record's content does not change after it is written; edit-and-send creates a new record and the original is unchanged when viewed again. *(slice 1: insert-only store, no update or delete; slice 2: `replay.int.test.ts` T1.1, `e2e/edit-and-export.spec.ts`)*
- [x] An exact replay sends the same method, URL, headers and body as the recorded request, and creates a new record. *(slices 2 and 3a: holds for no body and for JSON, XML, text and form bodies, `replay.int.test.ts` T1.3; multipart is slice 4; slice 4: multipart, inline and stored, `send.int.test.ts`, `replay.int.test.ts`)*
- [x] A call record disappears only after the user deletes it, one at a time or in bulk. *(slice 8: one at a time, `e2e/delete.spec.ts`; slice 9: a selection, `e2e/search.spec.ts`; T1.7)*
- [x] A call record shows the request as sent, response status, response headers, full response body and timing. *(slice 2: the panel shows all of these; slice 3a: a body over 16 MB is stored in full, T1.5, and read to its end with Load more, `e2e/bodies.spec.ts`; slice 3b: shown in a read-only Monaco editor. Renderer memory limits how far a very large body can be paged, T3.10)*
- [x] JSON and XML request and response bodies are shown pretty-printed. *(slice 3b: Pretty by default with a Raw switch, chosen from the recorded `Content-Type`; formatted page by page up to 17 MiB with stored bytes unchanged, `src/core/body-format.ts` unit tests, `e2e/bodies.spec.ts`; T1.8 guarded by `e2e/body-safety.spec.ts`)*
- [x] JSON, XML, plain-text, form-urlencoded and multipart requests can each be sent and are recorded. *(slice 3a: all but multipart, `send.int.test.ts` T1.2, T1.3; multipart is slice 4; slice 4: multipart on 6 methods, `send.int.test.ts`, `e2e/multipart.spec.ts`)*
- [x] A recorded multipart call can be replayed after the uploaded file is deleted from its original location. *(slice 4: T1.4, `replay.int.test.ts` inline and GridFS, `e2e/multipart.spec.ts`)*
- [x] History can be narrowed by environment, by saved request, by date range, and by a search term in URL or body. *(slice 9: `src/core/search.int.test.ts`, `e2e/search.spec.ts`; bodies stored as files, over 1 MiB, are not searched)*
- [x] History can be narrowed by HTTP method (one or several) and by the `Authorization` header value sent; filters combine, and each option shows its count. *(slice 9: `search.int.test.ts` faceted counts, `e2e/search.spec.ts`)*
- [x] A request shows every response it has received, newest first, and any one of them can be deleted without affecting the others. *(slice 7: `e2e/responses.spec.ts`; slice 8: delete from a chip, `e2e/delete.spec.ts`; only the target is removed, T1.7)*
- [x] A call can be resent from History, one at a time or as a selection; each resend creates a new record. *(slice 9: `e2e/search.spec.ts`, originals deep-equal after)*
- [x] A deleted call can be restored with Undo for a few seconds, then it is gone permanently. *(slice 8: `e2e/delete.spec.ts`; `call-store.int.test.ts` `deleteCall`, T1.7)*
- [x] The app shows the target design's shell: the circuit-trace pigeon logo, title bar with the active environment, sidebar tabs, and the status bar. *(slice 6: `e2e/shell.spec.ts`; screenshots compared with screens 01 and 02, `archive/workspace-shell`)*
- [x] Switching the active environment changes the `baseUrl` a saved request is sent to. *(slice 5: `e2e/saved-requests.spec.ts` outcome scenario, `e2e/environments.spec.ts`, `send.int.test.ts`, `url.test.ts` T2.5)*
- [x] A request exported as curl, run in a terminal, sends the same method, URL, headers and body. *(slices 2 and 3a: holds for no body and for JSON, XML, text and form bodies with a command up to 900 KiB, on macOS, `curl.int.test.ts` T2.4; a longer command is refused with the reason; multipart is slice 4; slice 4: a text-only multipart body, `curl.int.test.ts`; a binary file part is refused with the reason, as a command over 900 KiB is)*
- [x] The app runs as a local install on the personal machine with no account. *(slice 1: the author ran the packaged app from `npm run package` and sent a request with only `config.json`; no installer from `make` yet. Slice 5b held it again for the local web app: the author started `npm start` on the personal machine, used the app in Chrome with no account, and attested the phase 3 walkthrough on 2026-11-13, `archive/local-web-app`)*
- [ ] *(Author's judgement)* Postman/Insomnia goes unopened for REST work for two weeks, and finding and replaying a past call is faster than in Postman.

| # | Slice | Observable outcome | Status | Change |
|---|---|---|---|---|
| 1 | Send and record | Type a method, URL, query params and headers (including a pasted auth header), send, see status, headers, body and timing; the call appears in a history list; sending twice shows two entries | done | `send-and-record` |
| 2 | Preview, replay, export | Open a past call and see the request as sent and the response; replay it exactly or edit and send, and a new entry appears while the original is unchanged; copy either as curl and run it | done | `preview-replay-export` |
| 3a | Request bodies and storage | Send JSON, XML, plain-text and form-urlencoded bodies; replay and curl export send the same bytes; a body over 16 MB is stored and shown in full | done | `request-bodies-and-storage` |
| 3b | Editor and formatting | JSON and XML request and response bodies shown pretty-printed in the editor, with what is stored and sent unchanged; a response body cannot run as script | done | `editor-and-formatting` |
| 4 | Multipart with file copies | Send a multipart request with a file; delete the file from disk; replay the call and the server receives the same bytes | done | `multipart-with-file-copies` |
| 5 | Saved requests and environments | Save a request and edit it later; define environments (name + `baseUrl`), switch the active one, and the same saved request goes to the other `baseUrl`; calls link back to their saved request | done | `saved-requests-and-environments` |
| 5b | Desktop to local web app | One command starts a Node server bound to `127.0.0.1`; opening its address in a browser shows the app working as it does today (send, history, preview, replay, curl export, bodies, multipart, saved requests, environments); the Electron shell is gone; every existing e2e journey passes in a plain browser; a request to the server from another origin, or without the per-launch token, is refused and nothing is sent or recorded | done | `local-web-app` |
| 6 | Workspace shell in the design | The app looks like screens 01 and 02: the logo in the title bar, the environment selector in the title bar, a sidebar with Saved and History tabs (Templates appears in M2), request above response, the status bar; every existing e2e journey still passes | done | `workspace-shell` |
| 7 | Responses to this request | Send the same method and path three times and the response panel shows three response chips, newest selected; pick one to view it; the call record lists the other responses of its request | done | `responses-strip` |
| 8 | Delete with undo | Delete one response from the strip, the history list or the call record; it disappears, an Undo toast restores it for a few seconds, then it is gone permanently along with its stored bodies and file copies | done | `delete-with-undo` |
| 9 | Search, filter, resend | Screen 04: search text plus method, environment, `Authorization` header and date facets with counts, results table, resend one or a selection, delete a selection; an empty result says so and offers to clear filters | done | `history-search` |

**Order rationale:**
- Slice 1 goes first because it is both the thinnest end-to-end path and the riskiest. Recording the request exactly as it went over the wire through `undici` (T1.2, T1.3) underpins every later slice. It also carries the groundwork that has no visible outcome of its own:
  - the IPC contract with `zod`
  - the database connection with startup retry
  - the database name read from the environment, so e2e can use a `dp_test_*` database
  - the database-down behaviour

  It is expected to be the largest slice.
- Slice 2 next: immutability (T1.1) and exact replay (T1.3) are the product's reason to exist, and curl export is the same "request as data" transformation.
- Slices 3–4 before saved requests: GridFS, the 16 MB limit (T1.5) and file copies (T1.4) are technical risks with no workaround if the storage shape is wrong. They should fail while the storage design is still cheap to change.
- Slice 5 is finished before the re-cut slices start: environments and saved-request links are what slices 7 and 9 group and filter by.
- Slice 5b (local web app) before slice 6, by the author's decision of 2026-11-11 ("Right now option 1": a browser UI
  talking to a local Node server; a hosted web app is rejected for now because history and tokens stay on the machine,
  the budget is $0, there are no accounts, and a hosted server cannot reach `localhost` or VPN-only APIs). It goes first
  because every later slice is renderer work: building slices 6–9 on Electron means building their UI and e2e
  journeys on a platform that is then replaced. It is also the riskiest remaining slice: the Electron renderer
  hardening that AGENTS.md makes non-negotiable (`contextIsolation`, sandbox, CSP, narrow preload) is replaced by a
  localhost server that any open web page can reach, so a per-launch token, `Host`/`Origin` checks and the CSP as an
  HTTP header must hold before anything is built on it. `src/core/` does not import `electron` and carries over
  unchanged; the 16 IPC channels in `src/shared/ipc-contract.ts` become 16 HTTP endpoints validated by the same `zod`
  schemas.
- Slice 6 (shell) after 5b, because it makes every later slice cheaper: `src/renderer/app.tsx` is one 1857-line unstyled file, and slices 7–9 each add UI that the design places in the sidebar, title bar and response panel. Building them before the shell means building their UI twice. Its outcome is observable (the app matches screens 01/02 for what already works) and the existing e2e suite is its regression check. It is the slice most likely to overrun: renderer work cost most in slice 4.
- Slice 7 before 8: the responses strip is where a single delete first appears in the design, and it fixes what "the same request" means (open question below) before delete and search depend on it.
- Slice 8 before 9: single delete with undo is proven before bulk delete of a selection. Deletion is irreversible after the undo window (T1.7), and the cleanup carried from slice 3a (T3.9) belongs here.
- Slice 9 last: the biggest UI (screen 04) on top of a store that already groups, deletes and restores calls. The `Authorization` facet reads headers already recorded on every call; no new data is captured.
- Retention rules were part of the former slice 7. They are not in the target design and move to "Later".
- Monaco editor arrives in slice 3b, where formatting first needs it; slices 1, 2 and 3a show bodies as plain text.
- Slice 3 was cut in two, bodies first (author, 2026-11-06). Slice 3b must carry T1.8 and T2.6 from its first phase: it is the first time a body renders as anything but text. It also has to show a body held in a file, which is read a page at a time.

**Carried into later slices** from `archive/request-bodies-and-storage`:
- ~~Slice 4: recheck undici's headers timer with file bodies, and T1.5 for uploaded files.~~ Done in slice 4 (`send.test.ts`, `large-bodies.int.test.ts`).
- Slice 8 (was 7): delete must find chunks with no file document and finished files no call refers to (T3.9), and recheck the error when a file is removed during a read.
- From `multipart-with-file-copies` (code review CR9): `describeBody` opens one GridFS stream per 1 MiB page; one stream
  for the whole file would do. Pick up when touching stored-body reads, at the latest in slice 8.
- When the work machine's OS is decided: curl export fails on Linux above 128 KiB (T2.4, T3.4).

**Decisions needed before a slice can be planned** (PRD Open questions):
- Before slice 5b: ~~record the move from Electron to a local web app as an ADR~~ — accepted 2026-11-11
  (`decisions/0002-the-app-is-a-local-web-app-served-from-127-0-0-1.md`). `prd.md`, `tech-stack.md`,
  `infrastructure.md` and the AGENTS.md non-negotiables updated for it on 2026-11-11; slice 5b rewrites the AGENTS.md
  commands for the server. Left to `lz-plan`: how the server is started (npm script or packaged binary), the
  port, and how the browser receives the per-launch token. Screens 01–02 draw a window title bar; slice 6 renders it
  as a page header.
- ~~Before slice 1: database-down behaviour~~ — decided 2026-11-03: sending is blocked (`archive/send-and-record`).
- ~~Before slice 5: how saved requests are organised~~ — decided 2026-11-10: a flat list, tags later (`decisions/0001-saved-requests-are-a-flat-list.md`).
- ~~Before slice 7: what makes two calls responses to "the same request"~~ — decided 2026-11-11: "same method and path"
  (author). The host and environment do not separate them. Left to `lz-plan`: whether the query string is part of the
  path.
- ~~Before slice 8: where a call is held during the Undo window~~ — decided 2026-11-11: "held in the app" (author). The
  store is not touched until the timer ends; Undo is a renderer-only cancel. Length: 8 s, as in the design. Left to
  `lz-plan`: what happens to a pending delete when the app quits inside the window.

**Calibration:**
- **`test-harness`** (2026-11-02): one day. Configuration-heavy; a weak guide to feature slices.
- **Slice 1, `send-and-record`** (2026-11-03 → 2026-11-04): two days. Expected to be the largest
  slice, because it carried the groundwork: IPC contract, call-record schema, database connection,
  and database-down behaviour. The time went on:
  - a spike (A1, the driver bundled into the packaged app)
  - two plan reviews; one found that undici rewrites headers
  - a defect drift (`HEAD`)
  - a host code review with 9 fixes, one of them a tier-1 record mismatch

  Feature-only slices (2–7) should be smaller. Slice 2 did not confirm this.
- **Slice 2, `preview-replay-export`** (2026-11-05 → 2026-11-06): two days, the same as slice 1, with no
  groundwork to carry. The time went on:
  - two spikes; the non-ASCII one disproved its prediction and added a phase that changed slice 1's send
    path
  - a plan review that found curl's globbing and empty-value behaviour
  - a defect found through the author's packaged-app check (the panel opened off-screen)
  - a host code review with 8 fixes, two of them records that did not match the wire

  Most of the cost came from what undici and curl do, not from the feature. Slice 3 meets the same
  boundary with bodies, `content-length` and the 16 MB limit, so expect at least the same. Slices 5–7 touch
  undici less, and are the next check on whether feature slices cost less.
- **Slice 3a, `request-bodies-and-storage`** (2026-11-06 → 2026-11-07): two days for half of slice 3. The time
  went on:
  - three spikes; one failed and replaced `--data-binary`, which would have sent local files
  - two plan reviews, each followed by a revision
  - a false diagnosis in phase 6, written as a fix and then removed
  - two host code review passes with 11 fixes, including chunks left behind, a paging defect and an upload timeout

  The prediction held: undici, curl and GridFS took most of the time. Slice 3b touches none of them, but brings in
  Monaco, which has no earlier calibration.
- **Slice 3b, `editor-and-formatting`** (2026-11-07 → 2026-11-08): two days, the same as every slice so far, with
  no undici, curl or GridFS work. The time went on:
  - a spike whose "no worker" result did not hold inside this app's renderer, found only in phase 2
  - two plan reviews and six plan revisions, two of them answering defect drifts during the build
  - Monaco's lazily loaded JSON support throwing unregistered-service errors, missed by a console-only listener
  - a host code review whose findings ran to CR8

  Leaving the undici boundary did not make the slice cheaper; a new library cost the same. Two days a change is
  now the observed rate regardless of boundary. Slice 4 returns to undici, curl and GridFS with file bodies.
- **Slice 4, `multipart-with-file-copies`** (2026-11-08 → 2026-11-10): two days of work, opened on the 8th and closed
  on the 10th. The prediction "at least two days" held, but not for the predicted reason: the undici and curl probe
  matched the wire on the first try, and phases 1–3 needed no production change beyond the encoder. The time went on:
  - a probe and a spike before the plan was approved, and three plan revisions after two plan reviews
  - the renderer: a parts editor, an incremental parser, an eighth preload function, Edit of stored bodies
  - a hang in a boundary check, and a test that crashed its worker instead of failing
  - a host code review with 7 fixes, three of them async state in the renderer that every e2e scenario missed

  Slices 5–7 are mostly renderer and query work, the area that cost most here. Expect two days each.
- **Host code review:** found defects in all five changes after every other check passed: record-versus-wire
  mismatches in slices 1 and 2, storage and paging defects in slice 3a, Monaco service errors in 3b, async renderer
  state and unchecked header values in slice 4. One pass before merge is now expected
  (`test-strategy.md`). Plan for it in each slice.
- **M1 appetite:** about 2 weeks for 7 slices, now 8 changes. After 8 days of slice work, 5 of 8 changes and 9 of 13
  exit criteria are done. At two days a change, the remaining 3 take 6 days, for about 14 in all. That meets the
  appetite with no margin. Slice 5b adds a ninth change, about 2 more days: about 16 in all, over the appetite. Its
  unknowns are the e2e harness port (Playwright on Electron to a plain browser) and the localhost security model;
  neither has earlier calibration.
- **Slice 5b, `local-web-app`** (2026-11-11 → 2026-11-21): about four days of work across ten calendar days, against
  the two predicted. The time went on:
  - a spike (Chrome 157: workers, `Origin`, cookies) with four surprises, including zod's JIT probe tripping the CSP
  - three plan revisions, and a plan review that merged two phases to keep the gates green between commits
  - porting 13 main-process handler swaps to `page.route` stubs, and every e2e journey to Chrome
  - two review passes: `lz-review` found the `Origin` rule narrower than ADR 0002; `/code-review` found 10 issues, 7
    fixed, 2 deferred (token hardening, "Not ordered yet")

  Platform moves cost about twice a feature slice. Slices 6–9 return to renderer work, now on a browser host.
- **Slice 6, `workspace-shell`** (2026-11-21): one day. The time went on:
  - porting 43 e2e journeys to tabs and views, through scripted edits and then hand fixes
  - a Monaco and scrollbar resize loop
  - 10 code-review findings, all fixed, 4 of them with new e2e scenarios

  Renderer-only slices are faster than slices that touch undici or storage.
- **Slices 7–9** (2026-11-21), the same day: renderer and query work, with no new undici shapes. Each code review still
  found 9–10 issues. One was a data-loss blocker: the orphan sweep would have deleted saved requests' bodies.
- **M1 status (2026-11-21):** all 11 slices are built. Every exit criterion is met except the author's own judgement
  (two weeks without Postman/Insomnia). M1 closes when the author says so. Slices 6–9 are PRs #5–#8, stacked on one
  another and waiting for the author to merge them.
- **Merged:** slices 1, 2 and 3a reached `main` together on 2026-11-07, at `15c97c9`, with no pull request (author's
  instruction). "Done" here now means closed, archived and merged. Slice 3b reached `main` through PR #3 on
  2026-11-08. Slice 4 reached `main` at `7ab1f65` on 2026-11-09, fast-forwarded with no pull request (author's
  instruction), and was closed and archived on 2026-11-10. Slice 5b reached `main` through PR #4 on 2026-11-21 (`7635278`), closed
  before merge and archived after.

## Later milestones

### M2 — Templates from OpenAPI and WSDL (design screen 05)

Cut on 2026-11-21, before M1 closed. The author's instruction "continue … finish when roadmap will be finished"
outranks the rule "detail it when M1 closes". M1 waits only on the author's own judgement.

**Exit criteria**, from `prd.md`:
- [x] Importing an OpenAPI JSON file creates one request template per operation, filed into directories by tag or by
  first path segment, with a preview before generating. *(slice 10: `openapi.test.ts`, `template-store.int.test.ts`,
  `e2e/templates.spec.ts`)*
- [x] Importing a WSDL file creates one template per operation, filed by service and port, and a SOAP template sends
  and is recorded like any other call. *(slice 12: `wsdl.test.ts`, `wsdl.int.test.ts` on the wire,
  `e2e/templates.spec.ts`)*
- [x] An invalid file imports nothing and shows where it failed. *(slice 11: `openapi.test.ts`, `e2e/templates.spec.ts`; WSDL errors in slice 12)*
- [x] Re-importing the same spec updates its templates in place and does not change History. *(slice 11: `template-store.int.test.ts`, `e2e/templates.spec.ts`)*
- [x] The sidebar has three tabs: Templates (directories), Saved and History. *(slice 10: `e2e/templates.spec.ts`)*

| # | Slice | Observable outcome | Status | Change |
|---|---|---|---|---|
| 10 | OpenAPI import | Choose an OpenAPI JSON file; the dialog previews directories by tag or path segment; Generate fills the Templates tab tree (source → directory → operation); a template opens into the form and sends to the active environment's `baseUrl` | done | `openapi-import` |
| 11 | Re-import and errors | Importing the same spec again updates its templates in place, adding new operations and removing gone ones, with History unchanged; an invalid file imports nothing and the dialog says where it failed (JSON position, or the path that is missing) | done | `reimport-and-errors` |
| 12 | WSDL import and SOAP send | Spike WSDL parsing first. A WSDL file previews and generates one template per operation, filed by service and port; a SOAP template sends a `POST` with `SOAPAction` and an envelope, recorded like any call | done | `wsdl-import` |

**M2 status (2026-11-21):** all 3 slices are built, and every exit criterion is met. Slices 10–12 are PRs #9–#11,
stacked on M1's #5–#8 and waiting for the author to merge them. M2 closes with M1, which waits only on the author's
judgement. Calibration: the 3 slices took one day. Every code review found 9–10 issues; for WSDL, five came from
real-world shapes the spike's fixture did not have.

**Order rationale:** OpenAPI first, because it is the most common format and proves the template store, the tree and
the import dialog. Re-import and errors come second, on a store that already exists. WSDL comes last, because it is
the riskiest (`tech-stack.md`: weaker JS tooling) and is spiked before planning.

**Decision (PRD open question), confirmed by the author on 2026-11-22:** a template opens into the form unlinked, as
Edit of a call does. Save then makes a saved request from it. Templates are not edited in place; re-import replaces
them. Built that way in slice 10 (`archive/openapi-import`).

### Not ordered yet

Not in the target design. Order is set when the author asks for them.
- **GraphQL requests**, and grouping history by request type.
- **Retention rules** (moved out of M1 on 2026-11-11: not in the target design).
- **Side-by-side diff of two calls.**
- **Collection runner.**
- **OAuth2 token flows, cookie jar.**
- **Proxy, client certificates (mTLS), custom CA** — moves into M1 if assumption A1 (work APIs need no proxy) proves false.
- **WebSocket, gRPC, SSE.**
- **Search performance** (from `history-search` code review 6): `searchCalls` loads every send and completion
  summary on each query. Push the facet and date filters into MongoDB, and load completions only for the calls
  returned. Together with a stored, indexed `request.path` (from `responses-strip`), this replaces `listResponses`'s
  `$regex` scan.
- ~~**Editable request body in the code editor**~~ — moved to M3 slice 1 on 2026-12-04.
- **Harden the per-launch token against other software on the same machine** (author decision 2026-11-20, after
  `/code-review` of `local-web-app`, findings 4 and 6). Cookies are not isolated by port, so every 127.0.0.1 server
  the browser visits receives `dp_<port>=<token>`. The token URL also appears in stdout and in the browser-launch
  process arguments. Candidates are a token in a request header instead of a cookie, or handing the token to Chrome
  some other way. This changes ADR 0002's mechanism, so it needs its own change, plan and a superseding or amending
  ADR.

## Not in any milestone

From `prd.md` Non-goals:
- Pre-request scripts, response assertions, chaining values between requests.
- Import of Postman collections and environments.
- Accounts, multiple users, shared workspaces, sync between machines.
- Mock servers.
- Environment variables other than `baseUrl`.
- Reading or committing stored data outside the app.
- Redacting secrets in history.
- Size caps or truncation of stored response bodies.

## Closed

None.
