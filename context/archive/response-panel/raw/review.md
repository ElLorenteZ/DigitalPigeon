---
change_id: response-panel
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-12-08
updated: 2026-12-09 (F1 fixed; code review fixes from passes 1–3)
reviewed: working tree against origin/main (merge-base aa9354d), 6 phases, plan revision 2
delegated-to: /code-review passes 1–3 (2026-12-09), each on the fixes of the one before; pass 3 found no blocking bug, and its items 1, 2 and 4 were fixed. Those last fixes (a regex in `sentTo`, rounding in `msText`, a comment) have NOT been reviewed by a further pass
---

# Review: Restyle the workspace response panel as screens 01 and 09, and move it out of app.tsx

## Verdict

**merge-with-fixes** — the change follows its plan and records its departures, except one: the strip's new switch
styles also restyle the History sidebar's "Split by auth" button, which the plan puts out of scope (F1, fix now).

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
| Plan adherence | 4/5 | Every changed file outside `context/` traces to a path the plan names (`diff-vs-plan.sh`: no drift candidates). The 7 named-but-untouched paths are verification targets or Out of scope (`src/core/`, `src/server/`, `src/shared/` unchanged, as the boundary requires). 4 recorded decisions. One unrecorded drift into an Out of scope item (F1). |
| Convention compliance | 5/5 | AGENTS.md: bodies still shown only as text in the editor (the portal moves plain buttons), the CSP is unchanged (`body-safety.spec.ts` green in phases 3 and 6), the UI imports no undici or mongodb, e2e starts through `launchWithTestDatabase()`. No new dependency (lucide-react is in tech-stack). `context/` markdown is impersonal. |
| Lessons compliance | 4/5 | Followed: red runs for the 4 mechanisms the ledger claims (picked id, BOM note, slot `hidden`, picked request); test-strategy T2.10 cell and `revised:` line; invisible characters (byte search clean, the phase 3 literal caught and fixed in phase 6); History lookups by run-unique path (`/recorded-…`, `/sent-…`). Open: the code-review rule, since no pass has run. Minor gap: `authKey` has no recorded red run (F2). |
| Verification completeness | 5/5 | 6 of 6 phases done, each with its command and output; phase 6 holds all five gates and the byte search. Phases 2, 4 and 5 show `in-progress` in `diff-vs-plan.sh` because it reads the routing entry; the last section of each is `done` with evidence (known script defect, observation log 2026-12-08). |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| `statusClass`, `statusLabel`, `STATUS_TEXT` in `completion-view.tsx`; `outcome` in `call-text.ts` | Status helpers in `call-text.ts` (the leaf's `outcomeClass` calls `statusClass`); `outcome` stays in `app.tsx` | yes (phase 1) | decision |
| No CSS change in phase 4; `PartsList` keeps its literal test id | `.label` rule extended to response tab panels; `PartsList` takes `testId` | yes (phase 4) | decision |
| Strip label and key chip show `authLabel(auth)`; Split by auth before the chips | `authKey(auth)` with a unit test, `responses.spec.ts:189` ported; Split by auth at the row's right end | yes (phase 5) | decision |
| No edit to `e2e/bodies.spec.ts` in phase 6 | Literal U+FEFF at `:490` replaced with the escape | yes (phase 6) | decision |
| Out of scope: "The History sidebar's own 'Split by auth' button (`app.tsx:3602`, slice 7). Only the strip's control is restyled." | The History button (`app.tsx:2826`) uses `className="strip-toggle"`; phase 5 rewrote `.strip-toggle` (`src/index.css:1534-1579`) to borderless with padding `0 2px` and removed the pressed background and border. `.history-controls .strip-toggle` (`:2210`) sets only height and padding, so the History button lost its border and its pressed tint | **NO** | scope creep |

## Findings

### F1 — The strip's switch styles restyle the History sidebar's Split by auth button

- **Severity:** major
- **Where:** `src/index.css:1534-1579`, `src/renderer/app.tsx:2826`
- **Category:** drift
- **Finding:** `.strip-toggle` is shared by the responses strip and the History sidebar. The phase 5 rules apply to
  both. In History the button now has no border, and its pressed state differs from unpressed only by text colour
  (`.strip-toggle[aria-pressed='true'] { color: var(--text) }`); its `.switch` rules match nothing there. The plan
  lists this button under Out of scope, and the ledger does not mention it. Found by reading the CSS; not observed in
  a screenshot.
- **Disposition:** fix now (author, 2026-12-08) — fixed 2026-12-08: the switch rules are scoped to
  `.responses-strip`, the plain `.strip-toggle` rules restored; screenshots before and after in `progress.md`,
  "Review fixes — review.md F1".
- **Because:** the plan excluded this button explicitly; slice 7 owns its look. Scope the new rules to
  `.responses-strip .strip-toggle` (or give the History button its previous rules back), then confirm with a
  screenshot of History "By request" with Split by auth off and on, and record it in `progress.md`.
- **Ticket:** —

### F2 — `authKey` has no recorded red run

- **Severity:** minor
- **Where:** `src/renderer/response/call-text.ts` (`authKey`), `src/renderer/response/call-text.test.ts`
- **Category:** lesson
- **Finding:** phase 5 added `authKey` and 4 unit cases. The ledger records them passing, not failing with the
  abbreviation removed.
- **Disposition:** accept
- **Because:** `authKey` is display text, not a guard, refresh or fix. The cases compare its exact output, so there
  is no path by which a broken `authKey` passes them, which is the failure the standing rule exists for. Recorded so
  the gap is visible.

### F3 — "one" is a short substring in the Request as sent assertion

- **Severity:** nit
- **Where:** `e2e/responses.spec.ts`, scenario "Request as sent shows the request of the response on screen…"
  (`toContainText('one')`)
- **Category:** verification
- **Finding:** the assertion matches any header text containing "one". The mutation run shows it fails today
  (received text without "one"); a future default header containing those letters would weaken it.
- **Disposition:** accept
- **Because:** nit; the mutation run proved it red. Asserting `X-Run` and `one` in the same row would be stricter.

## Code review

Dispositions for `/code-review` findings (author, 2026-12-09).

| Pass · item | Finding | Disposition |
|---|---|---|
| 1 · 1 (pre-existing) | A response received but not recorded showed the Recorded chip | fixed (progress.md, "Code review fixes — pass 1") |
| 1 · 2 | `completion-view.tsx` and `request-as-sent.tsx` imported each other | fixed |
| 1 · 3 | The strip's auth key showed a short credential whole, or a cookie's first pair | fixed |
| 1 · 4 | A stray comment in `app.tsx` | fixed |
| 1 · 5 | Header and strip wrote one duration two ways | fixed |
| 1 · 6 | "Body JSON" over an empty body | accept — the tab names the declared type; an empty editor shows there is no body |
| 2 · 1 (important) | A network-error response has no "Request as sent" tab or Recorded chip, also when picked | fix later — plan.md Out of scope: the network-error header is a screen 03 state of slice 10; it renders as before this change. Ticket: `roadmap.md` M3, "Carried into later slices" |
| 2 · 2 (pre-existing) | History group names, the call record's Other responses line and its auth chip show credentials through `authLabel` / `abbreviate` | fix later — those views belong to slices 5 and 7; use `authKey` there. Ticket: `roadmap.md` M3, "Carried into later slices" |
| 2 · 3 | Pretty / Raw drawn inline for one frame before the portal | dispute — the slot is set in a ref callback during commit; React flushes that update synchronously before paint, so the inline copy is never painted |
| 2 · 4 | The outside notice ignored Split by auth | fixed (progress.md, "Code review fixes — pass 2") |
| 2 · 5 | The outside notice's fallback showed the whole URL with its query | fixed |
| 2 · 6 | The auth key appears in the label and in the chip | dispute — screen 09 (`drbb3`) draws both; the plan took the label from the design |
| 3 · 1 | `sentTo`'s fallback showed user info (`user:pass@…`) | fixed (progress.md, "Code review fixes — pass 3") |
| 3 · 2 | `msText` showed 999.7 ms as "1000 ms" | fixed |
| 3 · 3 | "no auth only" beside a "no auth" chip | accept — the label read "no auth only" before this change, and it says which responses are kept |
| 3 · 4 (pre-existing) | "Memoized" comment on `InlineBodyText`, which is not memoized | fixed (comment reworded) |

## Lessons candidates

- F1 — a class shared by an in-scope and an out-of-scope component carries a restyle across the boundary. The plan
  named the out-of-scope button but not that it shares the class. Prior incident not known; first instance.
- Agent file writes putting literal U+FEFF into a spec (phase 6) — already a standing rule; this is a further
  incident of it, caught by the rule's check.

## For the archive record

- The Pretty / Raw portal into a tab-row slot (A1) held with paged bodies; the controlled-state fallback was not
  needed.
- `authLabel` overflowed the strip at the app's width; the strip names auth by `authKey` ("Bearer …a91f"), the call
  record still by header.
- `app.tsx` went from 4673 to 3875 lines; the response pieces live in `src/renderer/response/`.
