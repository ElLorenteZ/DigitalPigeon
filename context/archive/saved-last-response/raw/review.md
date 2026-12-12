---
change_id: saved-last-response
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-12
updated: 2026-12-12
reviewed: main (merge-base 062428b) + working tree; 2 phases
delegated-to: /code-review, two runs on 2026-12-12 (10 distinct findings, none fixed; see F4)
---

# Review: Opening a saved request shows the latest call sent from it

## Verdict

**merge-with-fixes** — the change matches the plan with every divergence recorded, and both phases are evidenced;
general correctness has not been reviewed, and standing rule "Run code review once more…" expects a `/code-review`
pass on the code as it will merge (F1).

This review ran in the same session that planned and built the change. The reviewer wrote the code under review.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does
**not** cover general code correctness — logic errors, edge cases, efficiency, idiom.

General correctness was reviewed by `/code-review` (two runs, 2026-12-12). Its findings were not fixed: the author
asked to merge after reading them (2026-12-12, "merge to master"). They are listed under F4 as open.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 5/5 | Every changed file traces to a path the plan named (diff-vs-plan: no unplanned files); 4 divergences, all recorded as decisions in `progress.md`. `result-view.tsx` is named in the plan as a reference only and is unchanged, as planned. |
| Convention compliance | 5/5 | AGENTS.md: HTTP and storage stay in the server (the read is a server operation, `src/server/ipc.ts`); bodies render through the existing `CompletionView`; CSP untouched; tests use the test database (`openTestDb`, `launchWithTestDatabase`). New operation added to the all-operations HTTP test. |
| Lessons compliance | 4/5 | Rules 3 (red runs) and 9 (mutation counted) followed for 6 store/handler guards and 5 renderer guards; rule 4 (test-strategy cells) followed for T2.3, T2.9, T2.10; rule 7 (History by unique text) followed in (f). Rule 5 (code review after fixes) not yet satisfiable: no `/code-review` has run (F1). |
| Verification completeness | 5/5 | 2/2 phases done, each with commands and output; e2e scenarios run 3× (18 passed); full gates recorded (566 / 456 / 191). |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| A1: whether a replay keeps `savedRequestId`, "recorded either way" | Replays keep it (`send.ts:283-289`); a replay is the newest call (`ipc.int.test.ts`) | yes | decision |
| T1.1 store-method list not named | `getLatestCall` added to the list in `call-store.int.test.ts` | yes | decision |
| The open's answer guarded by `latestSavedOpen` | Guarded by `formIdentity` and `runCount`; typing after an open keeps the answer | yes | decision |
| Failed answer → "could not be loaded" | Also an unreadable call or one with no completion | yes | decision |
| In-flight notice shown only for a send whose result would land | `runOrigin === originSeq`, alongside the Edit copy's `notSent` | yes | decision |
| (a) checks the URL in view after an open | (a) runs in an 1100×500 window: at 800 px nothing scrolled with or without the guard | yes | decision |

## Findings

### F1 — General correctness unreviewed; no /code-review pass on the code as it will merge

- **Severity:** major
- **Where:** `src/renderer/app.tsx` (`openSaved`, `run`, scroll effect, in-flight notice), `src/core/call-store.ts`
  (`getLatestCall`)
- **Category:** lesson
- **Finding:** standing rule "Run code review once more on the code that the last round of review fixes produced"
  checks that `delegated-to` names a `/code-review` pass after the last fix. No pass has run; `app.tsx` adds four
  refs and two state values that interact with `run`, Edit and the strip.
- **Disposition:** fix now — done: `/code-review` ran twice; its findings are F4.
- **Because:** run `/code-review`; if it produces fixes, run it once more on the result.

### F2 — The "could not be loaded" branch for an unreadable call or one with no completion has no scenario

- **Severity:** minor
- **Where:** `src/renderer/app.tsx` `openSaved` (the `unreadable` / `!completion` branch)
- **Category:** verification
- **Finding:** scenario (e) covers a failed answer only. `getLatestCall` never returns a call without a completion
  (Phase 1 test), and an unreadable call needs a corrupted stored document.
- **Disposition:** accept
- **Because:** the branch renders the same `latest-error` element as (e); the store cannot produce the no-completion
  case, and the unreadable case would need a hand-made invalid document for one message.

### F3 — (f)'s red run fails on the in-flight notice, before the landing assertion

- **Severity:** minor
- **Where:** `e2e/saved-last-response.spec.ts` (f)
- **Category:** verification
- **Finding:** with the `originSeq` bump removed, (f) fails at "in-flight notice count 0". The assertion that the
  flying response does not replace the saved request's call is never reached in that run.
- **Disposition:** accept
- **Because:** both behaviours rest on the one bump; the drop of a landing result is the existing `originSeq` check in
  `run` (`request-header.spec.ts`, T2.10), and the red run shows the bump is required.

### F4 — /code-review findings, open at merge

- **Severity:** major (items 1, 2, 4) and minor (the rest)
- **Where:** `src/renderer/app.tsx` (`openSaved`, `run`, `newForm`, `openTemplate`, `saveForm`, in-flight notice),
  `src/core/call-store.ts` (`getLatestCall`)
- **Category:** verification
- **Finding:**
  1. Reopening a saved request while its own Send is in flight: the open bumps `originSeq`, so that Send's response
     never shows; the panel keeps the older call.
  2. After an open over another form's running send, the notice is hidden but Send stays Cancel, and Cancel aborts the
     other form's request.
  3. A change of environment after the open does not reload the shown call (excluded by plan Out of scope).
  4. New and opening a template keep a loaded last response on screen, while "Not sent yet" and the error are cleared.
  5. Save as new keeps the original's loaded response under the new saved request.
  6. `getLatestCall` has no `savedRequestId` index; a never-sent request walks every send.
  7. With the database down, the open shows "could not be loaded: Database not running" beside the system notice.
  8. The in-flight notice compares two refs during render.
  9. An unreadable newest call hides older readable ones.
  10. (pre-existing) A deleted call shown as the result stays on screen.
- **Disposition:** accept — merged without fixes at the author's request (2026-12-12). No reasons were given per item.
  Item 3 is out of scope by the plan. A follow-up change is the place to fix 1, 2, 4–7.

## Lessons candidates

- A viewport check that passes with its guard removed because the content fits the window (Phase 2, scenario (a)).
  The test checked "in view" on a layout where nothing ever scrolled. Rule 3 caught it. Prior incident not searched;
  `lz-lessons` decides.

## For the archive record

- A stored call has the shape of a send's outcome, so the response panel, strip and Recorded chip needed no change;
  only `openSaved` and two guards did.
- At 1100×800 the response panel of a short form ends at about 704 px: scroll-into-view checks need a shorter window
  to mean anything.
- An open now bumps `originSeq`, like Edit: a Send in flight from the previous form lands only in History.
