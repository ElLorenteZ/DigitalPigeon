---
change_id: response-panel
title: Restyle the workspace response panel as screens 01 and 09, and move it out of app.tsx
produced-by: lz-archive
archived: 2026-12-09
change-opened: 2026-12-08
ticket: null
verdict: merge-with-fixes (F1 fixed; code review fixes from three passes applied)
outcome: shipped
milestone: M3, slice 4 (roadmap.md)
branch: response-panel, PR #22, not merged at archive time
raw: raw/
---

## 1. What was built

The response components moved out of `app.tsx` (4673 → 3874 lines) into `src/renderer/response/` first, with no
spec edited: `ResultView`, `CompletionView`, `ResponsesStrip`, the body views, `PartsList`, and a leaf `call-text.ts`
for the short texts shared with History and search. Later `HeaderTable` and `RequestAsSent` got files of their own.

The response header follows screens 01 and 09: status pill, timer and size icons, and a Recorded chip with the
call's short id (`#d1d5ba…fe26`). A picked response shows its own call's id. The Body tab names the body's kind
("Body JSON"). Pretty / Raw sits at the right end of the tab row and hides with the Body tab. A new "Request as sent"
tab shows the call record's request content for the response on screen, including a picked one.

The strip: bordered chips with × inside, "N kept · delete any you don't need", Split by auth as a switch at the
row's right end with an auth-key chip, and the "not in X" notice as an amber box that says where the call went.

`CompletionView` is shared, so the call record's response column changed too (author: "Change both now").

**Differs from the plan:**
- The strip names auth by `authKey` ("Bearer …a91f"), not `authLabel`. The long form overflowed the row.
- Status helpers went to `call-text.ts`, not `completion-view.tsx`: the leaf `outcomeClass` needs `statusClass`.
- Code review hardened `authKey` (known schemes only, short credentials and cookie pairs hidden). The notice's
  fallback address drops the query, fragment and user info.
- A not-recorded response no longer shows a Recorded chip. This was pre-existing and was fixed on request.

## 2. Why this approach

Moving first and alone (as in `request-editors`) keeps the restyle diff readable, and the unchanged e2e suite is
the safety net for the move. Pretty / Raw reaches the tab row through a React portal into a slot held in state (a
callback ref). This leaves the view state inside `InlineBodyText` and `PagedBodyText`, which already reset per body and
rebuild paged Monaco models on a switch. Only plain buttons move, so nothing about Monaco or the CSP changes. "Request as
sent" reuses the call record's column through one `RequestAsSent` component. Its panel mounts on first selection, so a
stored request body is read only when asked for. A picked response keeps the `send` that `getCall` already returns,
so no contract change was needed.

## 3. What was rejected

- **Controlled Pretty / Raw state in `CompletionView`.** Paged bodies rebuild from decoded pages through `viewRef`;
  a controlled prop needs an effect to replay that, and the per-body reset moves to every parent, including the call
  record's request column. Kept as the fallback; the portal gate passed, so it was not needed.
- **Positioning the existing switch onto the tab row with CSS.** It breaks when the strip wraps, and screen readers
  still read the switch after the tabs.
- **Gating the restyle to the workspace until slice 5.** Two looks for one component, every phase testing both.
- **`role="switch"` for Split by auth.** It breaks `responses.spec.ts` locators. Author kept the button role.
- **× inside the chip as one element.** It nests a button in a button, or merges pick and delete. Both buttons stay
  siblings inside one bordered group.
- **Always mounting the Request as sent panel.** A third body view per response, and page reads nobody asked for.
- **`completion._id` in the Recorded chip.** Author chose the call's id, the one the call record's breadcrumb shows.
- **Moving the outside notice out of `responses-strip`.** The e2e specs look for it inside the strip.
- **"Postman would keep only the last one" note.** Left out (author).
- **Showing the auth key only in the chip** (code review 2.6). Disputed: screen 09 draws it in the label and the chip.

## 4. Surprises

- **A shared CSS class crossed the boundary.** `.strip-toggle` is also the History sidebar's Split by auth (slice 7,
  out of scope). The phase 5 restyle removed its border and pressed tint, unrecorded until lz-review F1. Fixed by
  scoping the switch rules to `.responses-strip`.
- **The portal assumption held** with paged bodies and Load more (gate: 13/13 body specs). The fallback was not
  needed.
- **`authLabel` at the strip's width** clipped the key chip; `authKey` exists because of it. Code review then showed
  that the first `authKey` showed short credentials and a cookie's first pair whole.
- **A literal U+FEFF** came back through the agent's file write in a new spec (`bodies.spec.ts:490`). The standing
  rule's byte search caught it in phase 6.
- **`curl.int.test.ts` "a command at the limit sends"** started timing out (about 7 s against 5 s) on this machine,
  on `main` too, and passed on a later run. It is not related to this change. `/usr/bin/curl` reports an x86_64
  build.
- **`diff-vs-plan.sh`** again reported routed phases as `in-progress` (it reads a phase's first section); already in
  the observation log.

## 5. What still stands

- Pretty / Raw depends on `CompletionView`'s `.tab-controls` slot. It is held in state, `hidden` off the Body tab,
  and the slot element never unmounts. If the switch vanishes or shows on the Headers tab, look there first
  (`completion-view.tsx`, `body-view.tsx` `BodyViewLabel`).
- The Request as sent panel and the Recorded id are right after a pick only because `CompletionView` is keyed per
  completion and `ResultView` passes `picked.sendId` / `picked.send.request`. Both are guarded by red-checked
  scenarios in `responses.spec.ts`.
- The response strip's switch styles live under `.responses-strip .strip-toggle`. The plain `.strip-toggle` is
  History's pressed toggle until slice 7.
- **Carried** (`roadmap.md` M3, "Carried into later slices"): a network-error response has no Request as sent tab
  or Recorded chip (slice 10); History group names and the call record's Other responses show credentials through
  `authLabel` / `abbreviate` (slices 5, 7). Use `authKey` there.
- Accepted: "Body JSON" over an empty body; "no auth only" beside a "no auth" chip; dates follow the browser locale;
  the formatter puts nested JSON on more lines than the design.
- Screens 01, 09 and 11 alignment (M3 exit criterion 1) awaits the author's judgement. Screenshots and design
  exports are in `raw/`.
- The last three code review fixes (`sentTo` user info, `msText` rounding, a comment) had no further review pass.
