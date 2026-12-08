---
change_id: request-editors
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-08
updated: 2026-12-08 (F1, F2 fixed)
reviewed: working tree against origin/main (merge-base 8317718), 6 phases, plan revision 2
delegated-to: /code-review — passes 1 and 2 on the code before the fixes, pass 3 on the code as it will merge (2026-12-08): no correctness findings, two nits
---

# Review: Restyle the query, headers, form and multipart editors, and move the request form out of app.tsx

## Verdict

**merge-with-fixes** — the change follows its plan, and every departure is recorded. Two minor items need fixing:
- one mechanism, `senderOnly`, was never shown red with that mechanism removed (standing rule);
- one ledger drift line cannot be read by the tools.

General correctness has not been reviewed.

This review ran in the same session that built the change. The reviewer wrote the code under review.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does
**not** cover general code correctness — logic errors, edge cases, efficiency, idiom.

General correctness has NOT been reviewed. Run `/code-review` before merging, and again after any fixes it produces
(standing rule "Run code review once more on the code that the last round of review fixes produced").

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 5/5 | Every changed file outside `context/` traces to a path the plan names (`diff-vs-plan.sh`: no drift candidates). `src/core/` and `src/server/` are unchanged, as the boundary requires. The 10 recorded decisions are inside the boundary, and none was found unrecorded. |
| Convention compliance | 5/5 | AGENTS.md: CSP unchanged (`body-safety.spec.ts` green), the UI imports no undici or mongodb, e2e starts through `launchWithTestDatabase()`, and no new dependency (lucide-react is already in tech-stack). `context/` markdown is impersonal. |
| Lessons compliance | 4/5 | These standing rules were followed: test-strategy cells (T1.2, T1.3, `revised:` line), invisible characters (byte search clean), History lookups by unique URL (`request-editors.spec.ts`), and red runs for 7 of the 8 mechanisms. Red runs are missing for `senderOnly` (F1). The code-review rule is still open: no pass has run yet. |
| Verification completeness | 4/5 | All 6 phases are done, each with its command output, and phase 6 holds all five gates. Phase 5's drift line is a list under a bare `**Drift:**`, which the ledger tools read as missing (F2). |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Phase 2 red run fails at the captured-URL assertion | Fails at the `Query name 1` value after × | yes (phase 2) | decision |
| `refusedHeaders` returns the reason | Returns `{index, name, senderOnly, message}`; `senderOnly` is found by probing core with the name, since `REFUSED_NAMES` is not exported | yes (phase 3) | decision |
| Multipart rule mirrors `wire.ts:176-183` | Asks `buildWireRequest` with one harmless part | yes (phase 3) | decision |
| "Choose file…" is a button opening a hidden input; a label is the fallback | A `<label>` wraps the input from the start | yes (phase 5) | decision |
| `part-file-{n}` reads "filename · size" | "filename size", as the design draws it | yes (phase 5) | decision |
| Text/File is a `radiogroup` | A group of pressed buttons, as the body type picker uses | yes (phase 5) | decision |
| No scenario for a late file read | Scenario with `holdReads`, shown red without the token | yes (phase 5) | decision |
| 7 `'Add file'` uses to port | 8, one in `saved-requests.spec.ts:209` | yes (phase 5) | decision |
| `Row` exported from `form-state.ts` | Exported as `[string, string]`; the file's local type was `readonly [string, string]` | yes (phase 1, Changed) | decision |
| A NAME / VALUE head | Shown only when the table has rows | yes (phase 2, Changed) | decision |

## Findings

### F1 — `senderOnly` is covered by tests but never shown red with that check removed

- **Severity:** minor
- **Where:** `src/renderer/request/header-check.ts` (`senderOnly`), `src/renderer/request/header-check.test.ts`
- **Category:** lesson
- **Finding:** The probe (refused with `x`, accepted as `x-{name}`) decides which notice text phase 4 shows. Five
  unit cases assert `senderOnly: true` and six assert `false`. The ledger records red runs for the multipart branch
  and for the `requestOf` step, but not for this probe. The only red run that touched these cases was the
  `() => []` stub, which removed everything. The standing rule "Show each test red with the behaviour it protects
  removed" asks for a run with this one mechanism removed, for example `senderOnly: false`, and the failing
  assertion recorded.
- **Disposition:** fix now — fixed 2026-12-08: two red runs (`senderOnly` forced false: 5 refused-name cases
  fail; the `x-{name}` half removed: the 2 bad-character names fail), `progress.md` "Review fixes".
- **Because:** one command, with the result added to phase 3's ledger entry.

### F2 — Phase 5's drift is a list under a bare `**Drift:**`, which the tools read as missing

- **Severity:** minor
- **Where:** `context/changes/request-editors/progress.md`, phase 5 (`**Drift:**` followed by four bullets)
- **Category:** verification
- **Finding:** The progress schema gives drift on one line (`**Drift:** decision — …`). `diff-vs-plan.sh` reports
  phase 5 as "drift: missing", and the close gate and archive step read the same line.
- **Disposition:** fix now — fixed 2026-12-08; `diff-vs-plan.sh` reads phase 5's drift.
- **Because:** start the line with `**Drift:** decision — …` and keep the four bullets under it.

### F3 — The script lists phases 3 and 4 as in-progress

- **Severity:** nit
- **Where:** `diff-vs-plan.sh:99` (reads the first `**Status:**` of a phase)
- **Category:** verification
- **Finding:** Phases 3 and 4 each have a routing section (`in-progress`) followed by the executing sibling's
  section (`done`). The schema makes the last section authoritative, and `phases.sh` reads it that way. The ledger
  is correct.
- **Disposition:** accept
- **Because:** the ledger follows the schema; the difference is in the review script, not in this change.

### F4 — No record that new labels were checked against existing `getByLabel` strings

- **Severity:** nit
- **Where:** `plan.md`, phase 2 ("Before adding a label, check it against the existing `getByLabel` strings")
- **Category:** verification
- **Finding:** The ledger does not record the check. The new names are `Remove {label} {n}`, `Remove part {n}` and
  `Part kind {n}`. The full suite (164) is green, so no existing locator was widened into a strict-mode failure. A
  widened locator that still matches one element would not fail, though.
- **Disposition:** accept
- **Because:** none of the new names contains an existing label string ("URL", "Header name", "Header value",
  "Part name", "Part value", "Part file", "Query name", "Form field"). Read in this review.

### F5 — /code-review passes 1 and 2: eight findings, six fixed

- **Severity:** major (findings 1 and 2, rated important by the passes); the rest pre_existing or nit
- **Where:** `src/renderer/request/parts-editor.tsx`, `src/renderer/request/header-check.ts`,
  `src/renderer/request/request-form.tsx`
- **Category:** verification (general correctness, delegated)
- **Finding and disposition, per item:**
  1. A press on the kind a part already has dropped a running read — **fixed**.
  2. The probe passed the form's query rows to core, which can throw `URIError` — **fixed as hardening**. It is not
     reachable today, because core throws the `Content-Type` refusal first (`wire.ts:181` before `:208`).
  3. A read after leaving Multipart restored the old form — **fixed**. It predated this change.
  4. A read after a same-count replacement landed in the loaded part — **fixed**. It predated this change.
  5. After a failed read, the same file could not be picked again — **fixed**. It predated this change.
  6. With several refused rows, every row is described by the first row's reason — **accept**. The notice follows
     screen 07, which draws one notice. Each row is still marked, and Send names its own reason. A per-row reason is
     new copy the design does not draw.
  7. On HEAD, `Content-Type` was blamed while Send refuses the body — **fixed**.
  8. The file box no longer shows the content type — **accept**. This is a planned design choice (plan, phase 5).
     The type is still sent and recorded, and the call record shows it.
- **Because:** evidence for each fix is in `progress.md`, "Code review fixes".
- **Follow-up:** `/code-review` pass 3 ran on the fixed code (standing rule). It found two nits and nothing else:
  - One refused-row description for several rows — the same as item 6, **accept** (reason above).
  - The failed-read message under a part is not red — **dispute**. The span has `role="alert"`
    (`parts-editor.tsx:236`), and the global rule `[role='alert'] { color: var(--err) }` (`src/index.css:266`)
    colours it red.

## Lessons candidates

- **Moving a component without moving the helper it relies on.** Research for this change found the move needed
  `requestOf` as well, and the first plan review caught the live check running on a different request from Send. A
  check that copies or re-derives the code path it must agree with (here, Send's filtering) can drift silently. No
  prior incident found in this session; it is possibly related to the undici-probing rule, which is about the same
  disagreement.
- **The review script reads the first section of a routed phase.** This is tooling, not this repository. It may
  recur in every change that routes a phase between executors.

## For the archive record

- The live refused-header mark depends on `header-check.ts` asking core. `senderOnly` is inferred from core's
  behaviour, because `REFUSED_NAMES` is not exported. A change to core's refusal messages or names shows up in
  `header-check.test.ts`.
- The parts editor's pick token lives in a ref beside the row ids, never in the part. `multipart.spec.ts` "a file
  read that finishes after the part was switched to Text and back is dropped" goes red without it.
- Deferred: the Query notice, which needs `withQuery` exported from `src/core`. Sizes stay KiB against the design's
  KB.
