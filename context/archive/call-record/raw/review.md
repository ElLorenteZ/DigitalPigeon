---
change_id: call-record
produced-by: lz-review
verdict: merge
created: 2026-12-09
updated: 2026-12-09
reviewed: main..6753d10 (branch call-record), 5 phases and 3 code review rounds
delegated-to: /code-review, three passes; pass 3's fixes (delete during a load, in-flight wording) have had no further pass — author's session instruction (2026-12-09) not to stop
---

# Review: Restyle the call record as screen 02

## Verdict

**merge** — every phase is done with command output and red runs, every drift is recorded, and no finding above
nit is open.

This review ran in the same session that planned and built the change, under the author's instruction to continue
without stopping. A reviewer who wrote the code has already decided it is correct; weigh it accordingly.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification
completeness**. It does **not** cover general code correctness — logic errors, edge cases,
efficiency, idiom.

General correctness was reviewed separately by `/code-review` (three passes; 14 findings, dispositions in
`progress.md`). The fixes from pass 3 have not been through a review pass.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | Phases 1–5 as planned with revision 1's crumb row; drifts recorded (env chip `title` and sr-only text; review fixes beyond the plan: `openingId`, `openPending`, delete during a load). |
| Convention compliance | 5/5 | `AGENTS.md`: content rendered as text only; no CSP change; no `src/core` / `src/server` / `src/shared` change; `CallPanel` moved out of `app.tsx` (M3 exit criterion 6). |
| Lessons compliance | 4/5 | Red run per mechanism (9 recorded, one redone after a stub hid the bug); test-strategy T2.10 cell updated; byte search clean; History read by own path or by stubbed answers. Code review re-run after passes 1 and 2, not after pass 3 (fixes listed). |
| Verification completeness | 5/5 | 5 of 5 phases done with output. Final gates: unit 564, e2e 176 (2.0m); integration 449 in Phase 5 (no server change since). Three earlier full e2e runs under machine load are recorded with per-file reruns. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Env chip as screen 02 (`env: <name>`) | Plus base address as `title` and sr-only text | yes (Phase 2, review 1.3) | decision |
| Crumb names the shown call | Crumb names the call last asked for (`openingId`) | yes (review 1.2) | decision |
| Panel shown while the next call loads | Hidden; "Loading the call…" until the latest open answers | yes (review 2.1) | decision |
| — | Delete during a load: drops the load; `opened` cleared when an open starts | yes (review 3.1, 3.2) | decision |
| — | In-flight record: "Waiting for the response…" | yes (review 3.4) | decision |
| Spec ports in Phase 2 | 10 spec files, `support.ts` | yes (Phase 2) | decision |

## Findings

### F1 — Pass 3's fixes have no review pass

- **Severity:** minor
- **Where:** `src/renderer/app.tsx` (`openCall`, `deleteLater`), `src/renderer/call/call-panel.tsx`
- **Category:** lesson ("Run code review once more on the code that the last round of review fixes produced")
- **Finding:** the standing rule allows the author to stop with the unreviewed fixes listed. They are listed here
  and in `progress.md`; the stop is under the author's session instruction, not an explicit decision on these fixes.
- **Disposition:** accept
- **Because:** each fix has a scenario shown red with it removed; the full suite passes; the next slice's code review
  covers `app.tsx` again.

### F2 — Crumb reads "History" when it returns to the request form

- **Severity:** nit
- **Where:** `src/renderer/app.tsx` crumb row
- **Category:** drift
- **Finding:** raised by all three code review passes.
- **Disposition:** accept
- **Because:** screen 02 draws "History"; the design is the target (author, roadmap). Author may overrule.

## Lessons candidates

- A get-call stub that answered with its own `_id` hid a bug the app's id comparison would show (red run 2 passed
  until the stub returned the id asked for). Prior incident unknown; `lz-lessons` to judge.
- Full e2e runs under heavy machine load failed different tests each time and took 26–51 minutes. Second
  occurrence of load-related e2e failure after the `curl.int.test.ts` timeout (observation log, response-panel).

## For the archive record

- The crumb row lives in the call view, not `CallPanel`, so it survives loads and failed opens; `openingId` and
  `openPending` keep the crumb, the panel and its actions on the same call.
- Accepted: "History" crumb label; no response size in the record; stacked layout ignores the tab-layout props.
