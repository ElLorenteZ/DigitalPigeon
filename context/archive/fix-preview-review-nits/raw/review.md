---
change_id: fix-preview-review-nits
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-18
updated: 2026-12-18
reviewed: working tree against origin/main (merge-base f7aacb3), 7 files outside context/ (2 new); 3 phases
delegated-to: nothing — general correctness is UNREVIEWED
---

# Review: Fix the open review items of the HTML preview

## Verdict

**merge-with-fixes** — every phase is done with command output and every divergence is recorded; one pre-existing
violation of a standing lesson in the same feature (literal U+FEFF characters in `preview-document.ts` and its test)
is fixed in this change (F1).

This review ran in the same session that planned and built the change. The reviewer wrote the code under review.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does
**not** cover general code correctness — logic errors, edge cases, efficiency, idiom.

General correctness has NOT been reviewed. Run `/code-review` before merging, and again after any fixes it leads to
(standing lesson "Run code review once more on the code that the last round of review fixes produced").

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 5/5 | `diff-vs-plan.sh`: every changed file is named in `plan.md`. The two named paths not changed are references (`AGENTS.md` for the CSP rule; `preview-document.ts` for the cap and prefix). Four divergences, all recorded as decisions. (The script reads each phase's first ledger section, the routing entries; the last sections are `done` with output, as `phases.sh` reports.) |
| Convention compliance | 5/5 | ADR 0005's decision holds: no parsing of the body, the sandbox and both CSPs unchanged; the restore shortens one accepted consequence, as the plan states. `AGENTS.md`: no CSP change. Response-only decoding keeps `change.md`'s boundary. |
| Lessons compliance | 4/5 | Applied: "Show each test red" (each new scenario red before the code or with its rule removed), "Update a test-strategy row" (T1.8), "Read History … by URL" (`sendAndSeeRowFor`, `sendHtmlBytes`), "Confirm a red run …" (mutation counts, rebuilds, restores recorded), "List what a spike did not try" (spike record has Not tried). Broken on `main` and found here: "Write invisible characters in source as escapes" (F1). |
| Verification completeness | 5/5 | 3 of 3 phases `done` with the plan's commands and output; repeat runs (bodies + body-safety 4× each in Phases 2 and 3); full suite 246 passed. Phase 1's id change is declared unverifiable in e2e (no trigger), verified by reading and typecheck. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Phase 1 red run: restore `sizeText` after the change | Test changed first and run against the unchanged code | yes — Phase 1 | decision |
| `htmlCharset`: plan silent on a `<meta>` declaring UTF-16 | Read as UTF-8 (HTML sniffing rule); one test pins it | yes — Phase 2 (lz-tdd) | decision |
| Phase 2 red runs: restore the UTF-8 decoder / disable the `<meta>` scan after the change | Scenarios run against the code before the change; BOM scenario red with its rule disabled | yes — Phase 2 | decision |
| Phase 3 body-safety: console treatment for the same-origin `/nav-self` error only | The remote `_self` link's `frame-src` violation and no-URL console error asserted exactly, then excluded or cleared | yes — Phase 3 | decision |
| A3: React key re-mount, with a ref write as fallback | Key re-mount used; scenarios green, so A3 held | implied by Phase 3's green scenarios; not stated as such | within plan |

No unrecorded drift found.

## Findings

### F1 — Literal U+FEFF characters in `preview-document.ts` and its test

- **Severity:** major
- **Where:** `src/renderer/response/preview-document.ts:14`; `src/renderer/response/preview-document.test.ts:25,28,32`
- **Category:** lesson
- **Finding:** Standing rule "Write invisible characters in source as escapes": its check (`LC_ALL=C grep -rln
  $'\xef\xbb\xbf' src e2e test-support`) lists both files. They are on `main` since `ca592ed` (`html-response-preview`);
  the Python edit scripts used then wrote `﻿` as the character. Not introduced by this change; same feature.
- **Disposition:** fix now
- **Because:** author's choice (2026-12-18); four characters in files of the same feature, behaviour unchanged.

### F2 — The response-only gate on charset decoding has no test

- **Severity:** minor
- **Where:** `src/renderer/response/body-view.tsx:88` (`preview && kind === 'html'`)
- **Category:** verification
- **Finding:** Request bodies as sent and JSON, XML and plain bodies stay UTF-8 by this gate. No scenario sends one
  of them with a non-UTF-8 charset, so removing the gate would not fail a test.
- **Disposition:** accept
- **Because:** the gate keeps existing behaviour (`change.md` puts those bodies out of scope); the plan claims no test
  for it, so the "Show each test red" rule is not engaged; a regression would only change how a body declaring a
  charset is decoded.

## Lessons candidates

- **The e2e CSP violation recorder accumulates across tests on one page.** `recordCspViolations` stores violations on
  the page's window, and `body-safety.spec.ts` runs four tests on one page; an expected violation in one test fails
  `expectNoCspViolations` in the next unless cleared. First occurrence; Phase 3 clears after asserting.
- **Python string literals in edit scripts turn `﻿` into the character.** Cause of F1 (html-response-preview,
  found here). A recurrence of the class the standing rule already covers, through a new mechanism; `lz-lessons` may
  sharpen the rule's Because or Check rather than add one.

## For the archive record

- HTML response bodies decode in their declared charset (BOM, Content-Type, `<meta>` in 1024 bytes, UTF-8), in Code
  and Preview; unknown labels fall back with a note. Request bodies and other kinds stay UTF-8.
- A body's `target="_self"` link is undone by re-mounting the frame on a load it did not start; the request still
  goes out. T1.8 asserts the same-origin 403 and the remote CSP refusal exactly.
- Spike surprise: `target=""` follows the base target and does not navigate; only `_self` (or the frame's name) does.
