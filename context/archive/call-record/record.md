---
change_id: call-record
title: Restyle the call record as screen 02 — action row, chips, other responses, stacked response
produced-by: lz-archive
archived: 2026-12-09
change-opened: 2026-12-09
ticket: null
verdict: merge (lz-review); three /code-review passes, pass 3's fixes unreviewed
outcome: shipped
milestone: M3, slice 5 (roadmap.md)
branch: call-record
raw: raw/
---

## 1. What was built

`CallPanel`, `CurlView` and `stateText` moved out of `app.tsx` (3,874 → 3,643 lines) into `src/renderer/call/` first,
with no spec edited. The record then took screen 02's look: request line as method badge and URL; chips with icons
(status, state, duration, `Sent …`, `Immutable record`, `env: <name>`, saved request, auth); actions "Delete",
"Copy as curl", "Edit & resend", "Resend exactly"; the hint with its icon; the response column stacked (headers, then
body with Pretty / Raw beside the BODY label, `CompletionView layout="stacked"`).

The way back is the breadcrumb: "History" (or "Search results") › `Call #<8…4>`. "Back to the request" is gone.

**Differs from the plan:**
- The crumb row lives in the call view, not in `CallPanel` (plan-review blocking finding): a failed open renders no
  panel, and the crumb is the only way back.
- Code review added state the plan did not have: `openingId` (the crumb names the call asked for) and `openPending`
  (no previous panel, with live Delete / Resend, under the next call's name while it loads); a delete during a load
  drops the load.
- The env chip keeps the base address as `title` and screen-reader text; screen 02 shows only the name.

## 2. Why this approach

Move-first kept the restyle diff readable, as in slices 3 and 4. Reusing `CompletionView` with a `layout` prop kept one
body view with paging and its `controls` portal; the stacked layout only re-arranges. Auth everywhere goes through
`authKey`, carried from slice 4's code review: the head of a credential is a secret, so the design's
`Bearer eyJh…a91f` became `Bearer …a91f`.

## 3. What was rejected

- **Restyle in place, move last.** A regression from the move could not be told from one from the restyle.
- **A separate stacked response component.** Two copies of the status, body and paging logic.
- **Keeping "Back to the request" beside the breadcrumb.** The roadmap outcome is one way back.
- **New visible names with old accessible names ("Replay", "Edit").** Breaks label-in-name; the specs were ported
  instead (~40 locators).
- **Crumb inside `CallPanel`.** Rejected by plan review: a failed open strands the user.
- **Crumb labelled by destination ("Request").** Raised by all three review passes; screen 02 draws "History".
  Accepted as drawn; the author may overrule.
- **Response size in the record.** Not drawn on screen 02; left out.

## 4. Surprises

- **A stub hid the bug it was meant to show.** The get-call stub answered with its own `_id`, so the app's
  `opened._id === sendId` check never matched a History row and a red run passed. The stub now returns the id asked
  for.
- **Each review fix opened the next finding.** Pass 1's crumb id fix showed a live previous panel under the next call's
  name (pass 2); hiding it showed deletes acting on the hidden call (pass 3).
- **Machine load broke the full e2e suite.** With Spotlight indexing and a VPN helper at about 300% CPU, three runs
  took 26, 51 and 7 minutes and failed different tests; each file passed alone, and the suite passed in 2.0 minutes
  once the load dropped.

## 5. What still stands

- `openCall` owns `openingId`, `openPending` and clears `opened` at start; `deleteLater` matches both `opened` and
  `openingId`. If the call view shows the wrong call or stays on "Loading the call…", look there first
  (`app.tsx`), and at `open-call-failures.spec.ts`.
- The crumb row is in `app.tsx` `.call-view`; `e2e/support.ts` `breadcrumb` / `showRequest` use it.
- `shortId` is 8 + 4 everywhere (breadcrumb, Recorded chip, edit banner), in `response/call-text.ts`.
- Pass 3's fixes have had no review pass.
- Screen 02 alignment awaits the author's judgement: `raw/shot-call-record.png` beside `raw/design-02-call-record.png`.
  The design's panels share one height; the app's request panel ends at its content.
