---
change_id: request-header-bar
title: Restyle the request header — save bar, request bar with coloured URL, and the Edit banner
produced-by: lz-archive
archived: 2026-12-06
change-opened: 2026-12-05
ticket: null
verdict: merge-with-fixes (fix-now findings fixed)
outcome: shipped
milestone: M3, slice 2 (roadmap.md)
branch: request-header-bar, PR #19 merged into main 2026-12-06
raw: raw/
---

## 1. What was built

The request header follows screens 01, 06, 10 and 11. `src/renderer/request/` now holds four new files. `request-bar.tsx`
has the method in its colour and the URL drawn as dimmed environment base, bright path and violet query, plus curl
and Send buttons with lucide icons. `save-bar.tsx` has the bookmark, the folder, the name, "Unsaved changes ·
<parts>", the unlinked chip and New / Save as new / Save. `form-origin.tsx` holds the Edit banner, "Not sent yet" and
the template and detected-environment notices. `form-state.ts` holds the pure rules: `urlRuns`, `changedParts`,
`belongsToCopy`, `templateTrail`, `pathOf`, `statusOf` and `sentText`, with 48 unit cases.

Three new pieces of state in `App` describe the form. Each is set and cleared where `formIdentity` moves:
- `baseline` is the saved request as opened or last saved, the input to "Unsaved changes".
- `origin` says where an unlinked form came from: a call (Edit) or a template.
- `detected` is the environment `followDetected` moved the select to.

Each Send or Replay result carries `resultFrom`, recorded when the run starts (`{form: identity}` or `{replay: seq}`).
Nothing in `src/core` or `src/server` changed.

**Differs from the plan:**
- The curl button's name comes from its content ("curl" plus `sr-only` "Copy as "), not from
  `aria-label="Copy as curl"`. `getByLabel('URL')` matches the substring "url" inside "curl", and 95 spec uses rely
  on that locator.
- Both sides of the compare go through `requestOf()`, so the compare covers what Save stores. A nameless row or an
  unpicked file part is not an unsaved change.
- Added by code reviews, not planned: Save on an Edit copy or template form ends the copy display, dropping any
  response that is not the copy's own; `run` drops a result that lands after an Edit made during the run
  (`originSeq`); `detected` holds an environment id and is set only if the sending form is still on screen; the
  banner status follows History live, with the date for a call not sent today (`sentText`).
- Opening a template or saved request over an Edit copy clears its response (`leaveCopy`), against the plan's Out of
  scope ("the previous response stays"); the author chose this, and it applies to an Edit copy only.
- Leading slashes past the first, after a base, are drawn faint (`extra`), not collapsed: the drawn copy has to keep
  the input's exact text for the caret to line up.

## 2. Why this approach

The form stays the only source of truth, as in `body-code-editor`. Everything new describes the form, and it changes
at the same four replacement points (New, open saved, open template, Edit), so a stale banner or marker comes from a
missed clear in one of those four places.

"Unsaved changes" compares the form with a baseline instead of setting a dirty flag. Typing a value back clears the
marker, and the compare can name the part. It costs one pure function.

The URL stays a real `<input aria-label="URL">` because 95 e2e uses fill it and read its value. The input's text is
transparent, and an `aria-hidden` copy behind it draws the coloured runs. The two stay aligned by copying `scrollLeft`
on scroll, select, keydown, keyup, input and render.

Results are tagged when they start, not when they land. "Is this response the copy's?" then has a decidable answer
(`belongsToCopy`) even with a send still in flight or a replay running.

## 3. What was rejected

- **Single-line Monaco for the URL:** it replaces the input 95 specs use. Monaco needed a paste helper in slice 1, and
  Enter-to-send would need re-wiring.
- **`contenteditable` with coloured spans:** it has no `value` for specs, and caret and IME handling on re-render is
  its known weak point.
- **Colour only while the field is not focused:** the colours vanish while typing, when they help most. It was kept
  as the fallback, but the alignment held (`scrollLeft` 1512 on both at 230 characters), so it was not needed.
- **Dimming the base of a full URL:** screen 11 `AXPRb` draws a full URL entirely bright.
- **Dirty flag on `onChange`:** it cannot clear when a value is typed back, and it cannot name the part.
- **"Unsaved changes" for unlinked forms:** an unlinked form has nothing to compare against. Screen 10 draws the
  unlinked chip instead.
- **Inline SVG paths:** the author chose lucide-react 1.88.0, pinned exactly. It passed the CSP recording in
  `body-safety.spec.ts`.
- **Visible "Editing saved request: …":** it is not in the design. It is kept as `sr-only` text so 15 assertions keep
  their meaning.
- **The design's 8+4 call id:** the app keeps `shortId` (6+4) everywhere until slice 5.
- **Collapsing the extra slashes** (code review nit): it would break caret alignment.
- **A ResizeObserver on the URL field, and `flex-shrink: 0` on the buttons:** both were added, and red runs showed
  neither changed anything, so both were removed.
- **Keyboard shortcuts:** the author chose "None", since Enter in the URL already sends.
- **Returning the template source from `getTemplate`** (fourth review nit 4): it changes the server, which is outside
  the boundary. The accepted risk is a stale source name if the list reloads during an open.

## 4. Surprises

- `getByLabel` matches a substring of any label: "Copy as curl" broke 9 scenarios through `getByLabel('URL')`.
- A flex row wraps before it shrinks: the save bar wrapped at the 710 px test width. Also, a scenario that passed
  alone held Save at 69% in view in the full suite, where the main area is narrower. A "63 passed" result from
  `--repeat-each` hid 3 failures; read the failure count, not the pass count.
- Several scenarios protect a pair of guards. Removing either half alone stays green: the `formLink &&` guard and
  Edit's baseline clear; the detected select check and the environment lookup; `onScroll` and the render re-sync.
- Scenario defects, not app defects, made the first runs fail:
  - the banner id was read before the call record switched to the new call;
  - search only works from the request view;
  - History was selected by position while a poll was still listing an in-flight row (now a standing lesson);
  - `--repeat-each` reuses the database, so each run needs its own names;
  - an earlier scenario left the select on an environment (`beforeEach` now selects All).
- Each of the four code-review passes found new edges in how results, Save and Edit interact, two of them rated
  important.

## 5. What still stands

- Load-bearing:
  - `belongsToCopy` and the `resultFrom` tag set in `run`;
  - the `originSeq` check in `run`;
  - `leaveCopy` in `openTemplate` and `openSaved`;
  - the clear of `origin` and the non-copy result in `saveForm`.

  If a response shows under the wrong form, look there first. `e2e/request-header.spec.ts` (23 scenarios) goes red
  for each.
- URL alignment depends on the mirror matching the input's font, padding and `line-height: 38px`, and on the
  `scrollLeft` re-syncs. A font or padding change in `.url-*` CSS breaks it silently, because no scenario measures
  pixels.
- Accepted:
  - a Send's response can land under a form opened after Send was pressed (New, open saved, template); only an Edit
    holds it back. This is older behaviour, and slice 4 decides it.
  - the template notice can name a stale source after a re-import during the open.
- Disputed, not reproduced: the coloured copy stopping up to 14 px short of the caret at the end of a long URL.
- Not reviewed by a code-review pass: the fourth pass's two fixes (`leaveCopy`, `sentText`), by the author's choice.
- Still differs from the design: the method select uses the browser's arrow; "← Back to the call" sits above the
  banner (slice 5); the "Response" heading over "Not sent yet" belongs to slice 4.
- Open in M3 slice 3: move `RequestForm`, `BodyEditor`, `RowsEditor`, `PartsEditor` out of `app.tsx` together.
