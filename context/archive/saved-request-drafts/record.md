---
change_id: saved-request-drafts
title: Keep unsaved edits of each saved request across switching and reloads
produced-by: lz-archive
archived: 2026-12-13
change-opened: 2026-12-13
ticket: null
verdict: merge-with-fixes (lz-review), fixes done; no third /code-review pass after Phase 5
outcome: shipped
milestone: none (author request)
branch: saved-request-drafts (PR #35, merge 4735390)
raw: raw/
---

# Keep unsaved edits of each saved request across switching and reloads

## 1. What was built

Each saved request keeps a draft of its unsaved edits (request, name as typed, folder choice). Opening a request with
a draft restores it, with "Unsaved changes" still measured against the stored request. A reload reopens the saved
request that was open, with its draft. Save, "Discard changes" (icon button) and typing the stored value back remove
the draft; deleting the request or its folder removes it too.

- Server: `savedRequestDrafts` collection (one document per saved request, body stored as a saved request's is:
  inline to 1 MiB, the `bodies` bucket beyond), `getSavedRequest` answers with `draft`, and the open request is a
  `settings` document (`open-saved-request`), as the active environment is.
- Renderer: a debounced (400 ms) write while something is unsaved; all draft and open-setting writes go through one
  promise chain; every form replacement flushes a pending write first; Save waits for the chain.

**Differs from the plan:** the plan missed that `sweepOrphanBodies` deletes unreferenced bucket files: draft bodies had
to be counted, orphan drafts deleted, and each rewrite had to remove the previous draft's files. The startup reopen
guard became "nothing happened in the form since load" (`formIdentity === 0` and `latestSavedOpen === 0`); the plan's
identity captured at the status change lost to a click made before the status turned up. Two `/code-review` passes
added Phases 4 and 5.

## 2. Why this approach

AGENTS.md keeps storage in the server, so drafts are MongoDB documents behind named operations, not browser storage;
that also makes them survive a new tab. Reusing the saved-request body storage means a draft holds whatever Save can
hold, files included. Keeping the stored request as the baseline means a restored draft reads as what it is: unsaved.

## 3. What was rejected

- **`localStorage`.** Against AGENTS.md; ~5 MB cap; blind to file parts.
- **In-memory drafts per tab.** Lost on reload; the author asked for both switching and reloads.
- **Autosave into the saved request.** Removes "Unsaved changes" and Save; calls mid-edit would link to an edited
  request.
- **The open request in the URL hash.** Reload only, not a new tab; the active environment sets the server pattern.
- **A separate `getDraft` round trip.** A second request per open and a flash of the stored form.
- **A write that outlives the page (`keepalive`).** 64 KB cap and a separate client path; the last 400 ms before a
  reload can be lost instead (accepted).

## 4. Surprises

- A stale draft write was invisible when switching: the next render's "nothing unsaved" delete removed it. Only a
  reload showed it; the scenario checks the stored draft and reloads.
- Several red runs were invalid at first: a test passing because a later write masked the stale one; mutations that
  matched nothing after the formatter reflowed lines; mutations that broke the file's syntax ("no tests"); and a 3×
  run against the build `red.py` left mutated (it restores the source, not the build).
- The machine's load (Spotlight, Docker Desktop: load average up to 48) made a full e2e run take 3.3 h with 18
  failures; each failing file passed alone, and the suite passed in 3.4 min at normal load.

## 5. What still stands

- Load-bearing: the draft effect and `draftWrites` chain in `src/renderer/app.tsx` (`flushDraft` must run before
  every form replacement); `draftKept` set when a write is scheduled; the startup guard; `dropDraft` and the sweep's
  orphan-draft delete in the stores.
- Accepted: edits in the last 400 ms before a reload; a reload's reopen can bring the request back after the user
  moved to another view; `environments.spec.ts`'s keyboard scenario is flaky on `main` (pre-existing).
- `e2e/saved-request-drafts.spec.ts` (a)–(j), each red without its guard.
