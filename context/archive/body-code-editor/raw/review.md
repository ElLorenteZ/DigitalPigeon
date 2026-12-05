---
change_id: body-code-editor
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-04
updated: 2026-12-04
reviewed: working tree against origin/main (merge-base 90d88c13); 5 phases; plan revision 2
delegated-to: two `/code-review` passes (2026-12-04); the second covered the BOM, rebuild and note fixes; the later nit fixes and literal-BOM cleanup change no behaviour and had no pass
---

# Review: Edit the request body in the numbered code editor, with the body type picker on the tab row

## Verdict

**merge-with-fixes** — every phase is evidenced and all drift is recorded, but two mechanisms claimed or relied on by
the ledger were never shown red (`lessons.md` "Show each test red with the behaviour it protects removed"), and
general correctness has not been reviewed.

This review ran in the same session that planned, built and tested the change. The reviewer wrote the code under
review; weigh the verdict accordingly.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does
**not** cover general code correctness — logic errors, edge cases, efficiency, idiom.

General correctness has NOT been reviewed. Run the host code reviewer (`/code-review`) before merging;
`test-strategy.md` expects one pass per change, and every change since slice 1 has had findings from it.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | Every changed file traces to a path the plan named, and no named path was left untouched (`diff-vs-plan.sh`). Seven recorded decisions and one recorded defect. Two decisions leave `RequestForm` and `BodyEditor` in `app.tsx`, against the plan and M3 exit criterion 6 (F4, accepted). |
| Convention compliance | 4/5 | AGENTS.md non-negotiables held in the diff: `src/renderer/request/*` imports no `undici` or `mongodb`; the CSP is unchanged; `src/core` and `src/server` are untouched (`git diff --stat -- src/core src/server` empty). One process deviation outside the diff: a dev-mode check ran a spec against a server not started by `launchWithTestDatabase()` (F5, accepted). |
| Lessons compliance | 3/5 | Spike "Not tried" rule met (`spike-editable-monaco.md`). `pageerror` recorded with `console`. T1.3's coverage cell updated in this change. "Show each test red" met for phases 2, 4 and the phase 5 helper check; not met for phase 1's hidden-picker claim (F1) or phase 3's rebuild-on-replacement and no-rebuild-on-keystroke mechanisms (F2). |
| Verification completeness | 5/5 | 5 of 5 phases marked done carry the command and its output. `diff-vs-plan.sh` reads phases 1 and 4 as in-progress because it takes each phase's first section (the routing entry); the last section of each says `done`, which the schema makes authoritative. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Phase 1: `RequestForm` moved to `src/renderer/request/request-form.tsx` | Stays in `app.tsx`; picker added in place | yes (phase 1) | decision |
| Phase 1 verification: shell, bodies, multipart specs | `multipart-edit-failures.spec.ts` added | yes (phase 1, from plan review) | decision |
| Phase 2: lone CR beside CRLF unspecified | `cr` takes precedence over `mixed` | yes (phase 2) | decision |
| Phase 3: `BodyEditor`, `bodyOfType` in `src/renderer/request/body-editor.tsx` | Stay in `app.tsx`; new `BodyTextEditor` in `body-text-editor.tsx` | yes (phase 3) | decision |
| Phase 3: typing behaviour undecided (plan review) | Monaco defaults kept (Tab indents, auto-close, auto-indent) | yes (phase 3) | decision |
| Phase 3: port `bodies.spec.ts:465` `toHaveValue` | URL checked in place; the 2 MiB body re-sent and compared at the wire | yes (phase 3) | decision |
| Phase 4: BOM and line-break checks on a JSON body | Typed-line-break check on a Text body | yes (phase 4) | decision |
| Phase 3 helper `fillBody` typed multi-line text | Fixed in phase 5: paste for text with a line break, drawn-text check inside the helper | yes (phase 5) | defect (in the helper, not the plan) |

No unrecorded drift found.

## Findings

### F1 — Phase 1's "picker stays rendered while hidden" was never shown red

- **Severity:** major
- **Where:** `src/renderer/app.tsx` (`BodyTypePicker`, `hidden={tab !== 'body'}`); `progress.md` phase 1
- **Category:** lesson
- **Finding:** The phase 1 entry states that `multipart-edit-failures.spec.ts:172` reads the picker while the form is
  hidden, as the reason the group is hidden rather than unmounted. No run with the group unmounted on other tabs is
  recorded, so whether that spec detects the difference is unshown. Standing rule "Show each test red with the
  behaviour it protects removed" applies.
- **Disposition:** fix now
- **Because:** a standing rule; the check is one mutation and one spec run.

### F2 — Two phase 3 mechanisms have no red run, and one has no durable scenario

- **Severity:** major
- **Where:** `src/renderer/request/body-text-editor.tsx` (the rebuild effect's `replaced` dependency; no rebuild from
  `text`)
- **Category:** lesson
- **Finding:** (a) The editor rebuilds its model when the form is replaced. No run with `replaced` removed from the
  effect's dependencies is recorded; `bodies.spec.ts` (Edit, then `expectFormBody`) probably detects it, unshown.
  (b) The model is never rebuilt from a keystroke, so the cursor and undo stack survive typing — the reason the plan
  rejected reusing `MonacoBody`. No durable scenario types two separate edits; the only check was the deleted
  dev-mode spec. A regression to text-driven rebuilds would pass the suite.
- **Disposition:** fix now (author, this review)
- **Because:** (a) needs one mutation run; (b) needs one scenario in `e2e/body-editor.spec.ts` typing two separate
  edits and checking both land in order, shown red with a text-driven rebuild.

### F3 — The ledger says a test database was left behind; it is gone

- **Severity:** minor
- **Where:** `progress.md` phase 3, Drift, "note — the throwaway database `dp_test_a8_devcheck` … is left in
  MongoDB"
- **Category:** verification
- **Finding:** `test-support/mongo-global-setup.ts:58-69` drops every `dp_test_*` database through
  `assertTestDbName` at integration setup, and phase 5 ran `npm run test:integration` after the dev check. A
  read-only `listDatabases` on 2026-12-04 found no `dp_test_*` database. The note is stale.
- **Disposition:** fix now
- **Because:** the ledger is read as fact by the close gate and the archive.

### F4 — `RequestForm` and `BodyEditor` stay in `app.tsx`, against M3 exit criterion 6

- **Severity:** minor
- **Where:** `src/renderer/app.tsx`; `context/foundation/roadmap.md` M3 exit criteria
- **Category:** drift
- **Finding:** M3 requires each slice to move the components it changed out of `app.tsx`. This slice changed both;
  they render `RowsEditor` and `PartsEditor` (slice 3's ground), and moving them alone creates a circular import.
  Recorded as a decision in phases 1 and 3.
- **Disposition:** accept (author, this review)
- **Because:** slice 3 moves `RequestForm`, `BodyEditor`, `RowsEditor` and `PartsEditor` together. The fix pass adds
  that note to the roadmap's slice 3 row so the criterion is carried, not lost.

### F5 — A dev-mode check ran outside `launchWithTestDatabase()`

- **Severity:** minor
- **Where:** session process, not the diff (`progress.md` phase 3, "Dev-mode check (A8)")
- **Category:** convention
- **Finding:** AGENTS.md: "e2e starts the server only through `launchWithTestDatabase()`". The A8 check started
  `npm run dev` by hand with `DP_MONGO_DB=dp_test_a8_devcheck` and drove it with a throwaway spec. The rule's purpose
  held — a `dp_test_*` database, history untouched, the database since dropped (F3) — and the spec was deleted.
- **Disposition:** accept (author, this review)
- **Because:** no code in the diff; the guard the rule protects was honoured. `launchWithTestDatabase()` starts the
  built server only, so there is no sanctioned way to drive `npm run dev`; nominated below.

### F6 — `diff-vs-plan.sh` misreads routed phases

- **Severity:** nit
- **Where:** tooling (`lz-review` script), not this repository
- **Category:** verification
- **Finding:** It reports the first section's status for phases 1 and 4; the schema makes the last authoritative.
- **Disposition:** accept
- **Because:** outside this repository; does not affect the verdict.

## Lessons candidates

- **Files written with a literal U+FEFF where `'﻿'` was meant** — three times in this change
  (`body-text.ts`, `body-text.test.ts`, `body-editor.spec.ts`), each caught by `grep -c $'\xef\xbb\xbf'`. An invisible
  character in source passes every gate. `src/renderer/app.tsx:3395` and `:3602` already hold literal BOMs on `main`.
  First change with incidents; three in one change is one occurrence of the class.
- **A test helper that types into a code editor changes the text it types** — `fillBody` sent multi-line text through
  `keyboard.insertText`, and Monaco auto-indented and auto-closed it; every spec passed because none typed a
  multi-line body. Same family as "A test named for a behaviour passed with that behaviour broken" (2026-11-06).
  First occurrence.
- **No sanctioned launcher for dev-mode (StrictMode) checks** — F5. First occurrence.

## For the archive record

- Monaco 0.57 takes input through Chrome's EditContext; Playwright's `keyboard.insertText` crashes the tab at about
  100,000 characters, and typed multi-line text is auto-indented. A paste event on `.native-edit-context` is exact
  and fast (2 MiB in 79 ms).
- The form keeps the body exactly; the editor writes back only on an edit, through `toEditor`/`fromEditor`. A BOM and
  CRLF-only bodies survive edits; mixed and lone-CR bodies become LF on the first edit, with a note shown before.
- Still standing: `RequestForm`, `BodyEditor`, `RowsEditor` and `PartsEditor` move out of `app.tsx` in M3 slice 3;
  bodies over 2 MiB in the editable editor and a trusted Cmd+V paste were never measured.
