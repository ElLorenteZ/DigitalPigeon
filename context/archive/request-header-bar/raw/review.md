---
change_id: request-header-bar
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-06
updated: 2026-12-06
reviewed: working tree against origin/main (merge-base 543923e5); 5 phases; plan revision 3
delegated-to: four `/code-review` passes (2026-12-06), each reviewing the previous pass's fixes; the fourth pass's two fixes (nits 2 and 5) were not reviewed, by the author's decision to stop
---

# Review: Restyle the request header — save bar, request bar with coloured URL, and the Edit banner

## Verdict

**merge-with-fixes** — every phase is evidenced, and twelve decisions are recorded with reasons. Two plan items
shipped differently without a record (F1, F2), one scenario was shown red for one of its three behaviours (F3), and
general correctness has not been reviewed.

This review ran in the same session that planned, built and tested the change. The reviewer wrote the code under
review; weigh the verdict accordingly.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does
**not** cover general code correctness — logic errors, edge cases, efficiency, idiom.

General correctness was reviewed by four `/code-review` passes (2026-12-06), each over the previous pass's fixes; the
fourth found nothing rated important. Its two fixes — `leaveCopy` when a template or saved request opens over an Edit
copy, and the banner's date for a call not sent today (`sentText`) — have not been reviewed by a pass. The author
stopped there ("Fix 2 and 5, then stop"), as the standing rule allows when the unreviewed fixes are named.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | Every changed file traces to a path the plan named or a recorded decision (`multipart-edit-failures.spec.ts`: phase 3 drift; `package-lock.json`: the lucide-react dependency, phase 1). Paths named and not changed are spec files the plan only runs, and `src/core/`, `src/server/`, which the plan excludes (`git diff --stat origin/main -- src/core src/server` empty). Two plan items differ without a record (F1, F2). |
| Convention compliance | 5/5 | AGENTS.md non-negotiables held: `src/renderer/request/*` imports no `undici` or `mongodb` (text search, none); the CSP is unchanged and `body-safety.spec.ts` passed with violations recorded; e2e servers started only through `launchWithTestDatabase()`, including the throwaway screenshot specs. The new dependency is recorded in `tech-stack.md`. No ADR touched (0001–0004 concern saved requests and hosting). |
| Lessons compliance | 4/5 | "Write invisible characters as escapes": BOM search clean at every phase. "Update a test-strategy row's coverage cell": T2.10 updated in this change. "Show each test red": met by the unit red steps and the 21 mutation runs recorded for phases 1–4; not for two of phase 1's three behaviours (F3); the overlapping-Edits banner line has no separate red run, recorded (F4). |
| Verification completeness | 5/5 | 5 of 5 phases carry the command and its output in their last section. `diff-vs-plan.sh` reads phases 1–4 as in-progress because it takes each phase's first section (the routing entry); the last section of each says `done`, which the schema makes authoritative (same reading as `body-code-editor` F6). |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| `changedParts` "body type switch with the same text" (no expected value) | counts as a body change; no body = None | yes (phase 2, lz-tdd) | decision |
| Curl button named by `aria-label="Copy as curl"` | name from content (`sr-only` "Copy as " + "curl") | yes (phase 1) | decision |
| Compare on the `RequestForm` shape | compare `requestOf(form)`, what Save stores | yes (phase 2) | decision |
| Save icon colour unspecified | accent only while something is unsaved | yes (phase 2) | decision |
| Status slot reuses `stateText` | "in flight" / "interrupted" | yes (phase 3) | decision |
| "A second Edit while the first is loading" as a new scenario | an assertion in the existing overlapping-Edits scenario | yes (phase 3) | decision |
| Detected notice cleared "at the next send" | also when a Replay starts (`run` is shared) | yes (phase 4) | decision |
| Screenshots "from an e2e run" | one throwaway spec per phase through `launchWithTestDatabase()` | yes (phase 5) | decision |
| T2.9 and T2.10 coverage cells | T2.10 only | yes (phase 5) | decision |
| `METHODS` import (not in plan) | removed, unused | yes (phase 1) | decision |
| Phase 4 command: three specs | `environments.spec.ts` added | in the entry's text, not its drift line | decision (F5) |
| Baseline cleared when the linked request is deleted (`plan.md:175`) | not cleared; the `formLink &&` guard hides it | **no** | unrecorded (F1) |
| Pure helpers incl. notice texts in `form-state.ts`, unit-tested | `pathOf`, `statusOf`, `templateTrail` in `form-origin.tsx`, no unit tests | **no** | unrecorded (F2) |

## Findings

### F1 — The baseline is not cleared when the linked saved request is deleted

- **Severity:** minor
- **Where:** `src/renderer/app.tsx` (`deleteFolder`, `deleteSaved`, where `setFormLink` clears the link); `plan.md:175`
- **Category:** drift
- **Finding:** The plan clears `baseline` "when the linked request is deleted (`:663`, `:690`)". Phase 2's ledger lists
  the clears in `editCall`, `openTemplate` and `newForm` only. The marker stays hidden because it renders only while
  `formLink` is set, so nothing visible differs today.
- **Disposition:** fix now (author, this review)
- **Because:** two one-line clears beside the existing link clears; the baseline cannot outlive its link if the guard
  changes.

### F2 — Banner and notice helpers are not where the plan put them, and have no unit tests

- **Severity:** minor
- **Where:** `src/renderer/request/form-origin.tsx` (`pathOf`, `statusOf`, `templateTrail`); plan Approach
  ("Pure functions go to `form-state.ts` (… notice texts) with unit tests")
- **Category:** drift
- **Finding:** Three pure helpers sit in the component file with no unit tests. e2e checks two branches (the
  `network` error code, a template trail with every part); an unparsable URL, a query kept in the path, an in-flight
  or interrupted call, and an empty directory are not checked anywhere.
- **Disposition:** fix now (author, this review)
- **Because:** move them to `form-state.ts` and add the unit cases; the cheap layer reaches every branch.

### F3 — Phase 1's scenario was shown red for one of its three behaviours

- **Severity:** major
- **Where:** `e2e/request-header.spec.ts`, "the dimmed base before a path is the selected environment's, follows a
  switch, and is not drawn for a full URL"; `progress.md` phase 1 (lz-e2e)
- **Category:** lesson
- **Finding:** The only red run removed the base entirely. No run shows the scenario failing when the base stops
  following the select (a stale environment) or when a base is drawn before a full URL. Standing rule "Show each test
  red with the behaviour it protects removed" applies.
- **Disposition:** fix now
- **Because:** a standing rule; two mutations and one spec run.

### F4 — The overlapping-Edits banner assertion has no red run of its own

- **Severity:** minor
- **Where:** `e2e/multipart-edit-failures.spec.ts` (banner line); `progress.md` phase 3 (lz-e2e)
- **Category:** lesson
- **Finding:** Removing the guard after Edit's body read fails the existing form assertion first. Recorded in the
  ledger.
- **Disposition:** accept
- **Because:** the banner and the form are set behind the same guard; a mutation separating them would be code
  written only to make the test fail.

### F5 — Phase 4's command widened without a drift line

- **Severity:** nit
- **Where:** `progress.md` phase 4 (lz-build)
- **Category:** verification
- **Finding:** `environments.spec.ts` was added to the plan's command; the entry says why in its text.
- **Disposition:** accept
- **Because:** the reason is recorded; a wider command checks more, not less.

### F6 — `diff-vs-plan.sh` misreads routed phases

- **Severity:** nit
- **Where:** tooling (`lz-review` script), not this repository
- **Category:** verification
- **Finding:** It reports the first section's status for phases 1–4, and "drift: missing" for phase 5, whose drift
  line is a list.
- **Disposition:** accept
- **Because:** outside this repository; same as `body-code-editor` F6.

## Lessons candidates

- **A scenario read History by position while a poll changed the list** — phase 3's in-flight scenario clicked
  `history().nth(1)` while the in-flight row was still being listed by a poll; fixed by selecting the row by URL. The
  observation log's 2026-11-23 entry ("Counting History rows while History refetches after a select change") is the
  same class through a different trigger (a refetch after a select change). Second distinct incident: candidate for a
  standing rule.
- **`getByLabel` matches a substring of any label** — `aria-label="Copy as curl"` matched `getByLabel('URL')` and
  broke 9 scenarios (phase 1). First occurrence.

## For the archive record

- The URL field stays an `<input aria-label="URL">` (95 spec uses fill and read it); colour comes from an
  `aria-hidden` copy behind transparent text, `scrollLeft` copied on scroll, select, key-up and render. Measured
  aligned at 1512 px of scroll.
- "Unsaved changes" compares `requestOf(form)` with the saved request as opened or last saved (`done.name`, trimmed);
  shown only while the form is linked.
- Each result carries its origin from when it starts (`{form}` or `{replay}`); an Edit copy shows "Not sent yet"
  until a result from its own form, or a replay started after the Edit, arrives.
- Still standing: the method select uses the browser's arrow; "Back to the call" stays above the banner (slice 5);
  the call id is 6+4 characters until slice 5.
