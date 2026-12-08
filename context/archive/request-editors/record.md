---
change_id: request-editors
title: Restyle the query, headers, form and multipart editors, and move the request form out of app.tsx
produced-by: lz-archive
archived: 2026-12-08
change-opened: 2026-12-06
ticket: null
verdict: merge-with-fixes (fix-now findings fixed)
outcome: shipped
milestone: M3, slice 3 (roadmap.md)
branch: request-editors, draft PR #21, not merged at archive time
raw: raw/
---

## 1. What was built

`RequestForm`, `BodyEditor`, `RowsEditor` and `PartsEditor` moved out of `app.tsx` (5114 → 4673 lines) into
`src/renderer/request/`, in one step with no spec edited. Shared helpers went to `form-state.ts` (`Row`,
`noFilePicked`, `requestOf`) and `src/renderer/text.ts` (`errorText`, `sizeText`). Nothing under `request/` imports
`app.tsx`.

The Query, Headers and Form tables follow screen 07: a NAME / VALUE head, an × per row (`Remove header 2`), and the
links "Add parameter", "Add header" and "Add field". Input labels did not change.

A header that Send would refuse is marked in its own row while typing: `aria-invalid`, a red outline, and one notice
under the table. `header-check.ts` `refusedHeaders(form)` decides this by asking core on `requestOf(form)`. Send is
unchanged; the server still refuses.

The parts editor has a Text/File switch per part. Switching clears the value or file and keeps the name. It also has a
file box with "Choose file…", "Add text part" / "Add file part", and the stored-copy notice. The Query editor got its
first e2e scenario (T1.3).

**Differs from the plan:**
- `refusedHeaders` returns `{index, name, senderOnly, message}`, not a reason string. `senderOnly` (sender-set name)
  is inferred by probing core, because `REFUSED_NAMES` is not exported.
- The multipart `Content-Type` rule asks `buildWireRequest` with a harmless one-part body instead of mirroring
  `wire.ts`: with the real parts, a body error replaced the header's reason.
- Text/File is a group of pressed buttons, not a `radiogroup`. "Choose file…" is a `<label>` wrapping the input. The
  file text reads "name size".
- Added by code review, not planned: a file read is dropped if it finishes after a kind switch, after leaving
  Multipart, or after a same-count form replacement. Pressing the current kind keeps a running read. After a failed
  read, the same file can be picked again. HEAD no longer blames `Content-Type`.

## 2. Why this approach

The move came first and alone. "e2e green with no spec edited" can only show a pure move if nothing visual changed in
the same step.

The live mark calls core's own checks rather than copying them, and it runs on `requestOf(form)`, the request Send
builds. If the renderer copied the rules, a refusal added to core later would go unmarked. Checking the form as typed
would also disagree with Send whenever filtering drops parts. A parity table in `header-check.test.ts` compares the
result with `buildWireRequest` case by case.

Pick tokens and row ids live in refs beside the parts, never in the part, so Save and "Unsaved changes" never see them.

## 3. What was rejected

- **Copying `REFUSED_NAMES` and the name and value checks into the renderer:** a second rule set that core's
  integration tests never check.
- **Checking the form as typed (plan revision 1):** it marks a row that Send accepts when an unpicked part is the only
  part. The plan review caught it; a parity test on the same unfiltered input stayed green.
- **Parsing the server's `Invalid header "X"` message after Send:** it couples the UI to an error string, and it cannot
  tell apart two rows with the same name.
- **Marking only after a failed Send:** the author chose live marking (2026-12-07).
- **Moving the components one at a time, or importing helpers back from `app.tsx`:** that creates an import cycle
  (`body-code-editor` F4).
- **Keeping both the text and the file while toggling:** hidden per-row state; the author chose "switch clears".
- **A query notice built with `URLSearchParams`:** a second encoder that can disagree with `withQuery`. Deferred; it
  needs `withQuery` exported from `src/core`.
- **Radios for Text/File:** an arrow key would switch the kind and discard the value.
- **KB units:** `sizeText` is shared with the slice 4 and 5 views. Sizes stay KiB/MiB.
- **Disabling Send on a refused row, or a mark outside the Headers tab:** not drawn, not decided.

## 4. Surprises

- Plan review found that the first plan checked a different request from the one Send sends. The fix was to share
  `requestOf`, which meant moving it out of `app.tsx` too.
- Three TDD cycles each found an ordering or duplication bug in the refusal check: an early return skipped the
  `Content-Type` mark; a body error replaced the header reason; a bad `Content-Type` value was reported twice.
- Three late-read bugs in `PartsEditor` predated this change (code review items 3–5). Two scenarios first passed
  unfixed and had to be rewritten: a successful pick remounts the input through its `key`.
- The `URIError` hardening (code review item 2) is unreachable today. Core throws the `Content-Type` refusal
  (`wire.ts:181`) before it encodes the query (`:208`).
- `diff-vs-plan.sh` reads the first `**Status:**` of a routed phase, so it reports done phases as in-progress (F3).

## 5. What still stands

- `header-check.ts` depends on core's behaviour, not its exports:
  - `senderOnly` means refused as `{name}` but accepted as `x-{name}`;
  - the multipart rule depends on the order inside `buildWireRequest`.
  A change to core's refusals or messages shows up first in `header-check.test.ts`.
- With several refused rows, all point at one notice, whose text names the first row (accepted, F5 item 6; screen 07
  draws one notice). Send names each row's own reason.
- The file box does not show the content type (planned). It is still sent and recorded.
- If a file lands in the wrong part, look first at `parts-editor.tsx`: `ids`, `picks` and `mounted` are regenerated
  when the count or `replaced` (formIdentity) changes. `multipart.spec.ts` "the parts editor" covers five cases.
- Open:
  - the author's judgement of the screen 07 screenshots (M3 exit criterion 1; `raw/shot-07-*.png`);
  - the deferred Query notice.
- Lessons candidates, not promoted:
  - a check that re-derives the code path it must agree with can drift silently;
  - the review script misreads routed phases.
