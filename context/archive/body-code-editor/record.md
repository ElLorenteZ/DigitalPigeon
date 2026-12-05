---
change_id: body-code-editor
title: Edit the request body in the code editor, with the body type picker on the tab row
produced-by: lz-archive
archived: 2026-12-05
change-opened: 2026-12-04
ticket: null
verdict: merge-with-fixes (fix-now findings fixed)
outcome: shipped
milestone: M3, slice 1 (roadmap.md)
branch: body-code-editor, PR #18 open, not merged at archive time
raw: raw/
---

## 1. What was built

The request form's JSON, XML and Text body is typed in an editable Monaco 0.57 editor with line numbers and the app
theme (screen 01); Form and Multipart keep their editors. The body type picker moved from its own row onto the
Query / Headers / Body tab row, hidden (not unmounted) on other tabs. Monaco set-up moved from `app.tsx` to
`src/renderer/monaco.ts`; `useBodyEditor` takes `readOnly` and `ariaLabel`.

The form stays the only source of truth. `src/renderer/request/body-text.ts` holds a pure rule: `toEditor` strips a
leading BOM and picks the model's line-break type (CRLF only when every break is CRLF); `fromEditor` writes an edit
back with the BOM restored and every break in that type, and an emptied editor writes `''`. `BodyTextEditor`
rebuilds the model only when the form is replaced (`replaced` = form identity), never per keystroke or type switch
(`setModelLanguage` instead), so cursor and undo survive. Mixed or lone-CR bodies show a note before the first edit
turns them LF. Nothing in `src/core` or `src/server` changed behaviour.

**Differs from the plan:**
- `RequestForm` and `BodyEditor` stay in `app.tsx`: moving them alone creates a circular import with `RowsEditor`
  and `PartsEditor`. M3 slice 3 moves all four (review F4).
- The plan rebuilt the model on a body type switch; code review showed that wiped undo history. Switching now only
  changes highlighting.
- An emptied BOM body sent 3 invisible bytes (code review); fixed in `fromEditor`.
- 7 pre-existing literal U+FEFF in `app.tsx` and two `src/core` tests rewritten as `'\uFEFF'`, outside the boundary,
  at the author's request, with a new standing lesson.

## 2. Why this approach

Monaco's model cannot hold a body exactly: it drops a leading BOM and keeps one line-break type. Reading the body
back from the model would change bytes on every resend or save of an Edit or saved request, with no edit made, and
break T1.3's "record built from what was sent" contract. Keeping the form as truth and writing back only on a user
edit means an unchanged body is sent as loaded, whatever Monaco makes of it. The author chose "Keep bytes until
edited": BOM and CRLF-only bodies survive edits too; only mixed and lone-CR bodies are normalised, with warning.
The rule is a Monaco-free function, so the byte contract is unit-tested (25 cases) without a browser.

## 3. What was rejected

- **Model as source of truth** (`getValue()` on send/save) — changes BOM/CRLF bytes with no edit; breaks unchanged
  resend tests and T1.3.
- **Drop the BOM and unify line endings on first edit, with a note** — offered; author chose to keep BOM and CRLF.
- **Keep the textarea for BOM or CR bodies** — two editors in step, and those bodies would not match screen 01.
- **Test-only hook to set or read model text** — rejected already in `editor-and-formatting` as test paths in
  production code. e2e types short text and dispatches a paste event for long or multi-line text.
- **`keyboard.insertText` for all e2e input** — crashes the tab near 100,000 characters; 41 s at 70,000.
- **`editContext: false`** — same insertText cost in the spike; departs from Monaco's Chrome default.
- **Monaco's own EOL detection** — opened `a\r\nb\nc` as LF and `a\rb` as CRLF; the rule sets EOL with `setEOL`.
- **Reuse `MonacoBody` fed by form text** — replaces the model on every text change: cursor and undo reset per key.
- **Monarch-only editor without the JSON worker** — rejected in `editor-and-formatting` (a grammar to maintain).
- **Visible "remove BOM" action** (code review) — minimal fix taken instead: an emptied editor is an empty body.
- **Writing back on a delay or on send** (code review nit, per-keystroke cost) — would end the form being truth.
- Not done, by scope: CRLF/LF switch, JSON validation/completion in the request editor (`jsonDefaults` stays
  global), request-body pretty-print, paging a large typed body, save bar / URL bar (slice 2), Query/Headers/Form/
  Multipart restyle (slice 3).

## 4. Surprises

- The spike predicted "works, but slow" for 2 MiB. The editor loads 2 MiB in 64 ms and a paste takes 79 ms;
  Playwright's `keyboard.insertText` is the slow part (superlinear from about 10,000 characters, crash at 100,000).
- Monaco 0.57 takes input through Chrome's EditContext (`div.native-edit-context`); a paste dispatched on the hidden
  textarea is ignored.
- Typing multi-line text into Monaco auto-indents and auto-closes brackets. `fillBody` silently changed what tests
  typed, and every spec passed because none typed a multi-line body. Fixed: paste for line breaks, drawn-text check
  inside the helper (logged in `lessons.md`).
- `mouse.click` at a bounding-box point below the fold types nowhere; a locator click on `.view-lines` scrolls first.
- Undo in plaintext steps by word, and JSON auto-closes `{` to `{}`; two expected values for the undo scenario were
  wrong for those reasons.
- The review's F1 claim (a spec depends on the hidden-not-unmounted picker) was wrong: the red run showed none does.
- The agent's file writes put literal U+FEFF into three files; the third distinct change with such characters, so a
  standing rule was promoted.

## 5. What still stands

- Load-bearing: `body-text.ts` (`toEditor`/`fromEditor`) and the rebuild effect's dependencies `[editor, replaced]`
  in `body-text-editor.tsx`. Adding `text` or `language` there resets cursor and undo; e2e scenarios 9 and 11 in
  `e2e/body-editor.spec.ts` go red if so.
- e2e input path: `fillBody` / `pasteInto` in `e2e/support.ts` dispatch a ClipboardEvent on `.native-edit-context`.
  A Monaco upgrade that changes its input element breaks every body-typing spec first.
- Each keystroke copies the whole model text and rewrites line breaks (accepted; under 100 ms at 2 MiB). Check here
  first if typing in a large body lags.
- `useBodyEditor` reads `readOnly`/`ariaLabel` once at creation; a caller that changes them later is ignored.
- Never measured: bodies over 2 MiB in the editable editor; a trusted Cmd+V paste.
- StrictMode double mount was checked once by hand against `npm run dev` on a `dp_test_*` database (review F5);
  `launchWithTestDatabase()` cannot start the dev server.
- Open in M3 slice 3: move `RequestForm`, `BodyEditor`, `RowsEditor`, `PartsEditor` out of `app.tsx` together.
