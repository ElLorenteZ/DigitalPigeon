---
change_id: fix-preview-review-nits
title: Fix the open review items of the HTML preview, from error ids to link navigation
produced-by: lz-archive
archived: 2026-12-18
change-opened: 2026-12-18
ticket: null
verdict: merge-with-fixes (lz-review; F1 fixed, F2 accepted); /code-review two rounds, fixes applied, the second round's fixes not re-reviewed
outcome: shipped
milestone: none (follow-up to html-response-preview)
branch: fix-preview-review-nits (PR #39, commit c2627f5, merge fed22ed)
raw: raw/
---

# Fix the open review items of the HTML preview, from error ids to link navigation

## 1. What was built

Four items left open by `html-response-preview` (`context/archive/html-response-preview/record.md`, section 5):
- **Error id:** a failed preview join renders `{testId}-preview-error`. Before, it shared `{testId}-error` with a
  failed page read.
- **Cap note:** the note reads "the first 16,777,216 characters". Before, it said "16.0 MiB", and the cap counts
  string length, not bytes.
- **Charset:** an HTML response body is decoded in its declared charset, in both Code and Preview (`src/core/charset.ts`,
  `htmlCharset`). The order is BOM, then the Content-Type `charset`, then a `<meta>` in the first 1024 bytes, then
  UTF-8. A label no decoder knows is skipped, and a note names it along with the encoding actually used.
- **`_self` links:** when the preview frame loads anything it did not start, `PreviewFrame` re-mounts it (React key)
  with the same `srcdoc`.

**Differs from the plan:**
- An unknown label was planned to fall back to UTF-8 at once. It now falls through to the next source, as browsers
  do. This was the code-review round 1 fix, by the author's instruction.
- The `<meta>` scan grew in code review: comments are skipped, attributes are parsed per tag, `content=` counts only
  with `http-equiv`, and x-user-defined is read as windows-1252.
- A `<meta>` declaring UTF-16 is read as UTF-8 (the HTML sniffing rule). The plan didn't cover this case.
- `body-safety` also asserts the remote `_self` link's `frame-src` violation and its URL-less console error, then
  clears the recorder.
- Literal U+FEFF characters in `preview-document.ts` and its test, on `main` since `ca592ed`, were replaced with
  `﻿` (review F1).

## 2. Why this approach

- **Restore, not prevent:** the parent watches the frame's `load` events, so nothing reads the body. That keeps
  ADR 0005's rule that the UI never parses response markup. The spike showed that only `target="_self"` (or the
  frame's name, which it lacks) navigates the frame, and that a load-event reset restores the preview after
  same-origin, remote and error-page navigations, by mouse or by keyboard.
- **Header, then `<meta>`:** the author's choice. Pages that declare their encoding only in `<meta>` would otherwise
  stay garbled, and this is the order browsers use.
- **Decoding only HTML responses:** `change.md` puts request bodies and other kinds out of scope. The gate in
  `BodyText` is `preview && kind === 'html'`.
- **Characters, not bytes, for the cap:** the cap bounds the joined string, which is measured in UTF-16 code units.

## 3. What was rejected

- **Rewriting `target="_self"` before `srcdoc`, to prevent the request:** it parses untrusted markup in the UI.
  `html-response-preview` and `editor-and-formatting` (DOMParser) rejected that, and it would need an ADR superseding
  0005. The author chose restore.
- **CSS `a, area { pointer-events: none }` in the prefix:** Enter on a focused link still navigates, and the body's own
  `!important` rule undoes it. It would also block the Cmd+click tabs that are wanted (spike G1).
- **CSP `navigate-to 'none'`:** Chrome 159 reports it as unrecognized and ignores it (spike G3).
- **Charset from the header only:** this loses `<meta>`-only pages (author).
- **Decoding every body kind by charset:** outside the boundary.
- **Capping the preview by bytes so "MiB" stays right:** bytes don't bound the string for multi-byte text.
- **Checking `frame.contentWindow.location` to tell an own load from a navigation (code review):** this can't work.
  The sandboxed frame's origin is opaque, so reading its location throws even for `about:srcdoc`.
- **Capping the number of re-mounts (code review):** accepted without a cap. No loop was observed, and a cap could
  stop legitimate restores.

## 4. Surprises

- **`target=""` doesn't navigate the frame** (the prediction was that it would). An empty target falls back to
  `<base target="_blank">` and becomes a blocked popup. A relative URL without a target doesn't navigate either.
- **The restore doesn't stop the request.** `GET /nav-self` reaches the app, which answers 403 without the session
  cookie. The other page shows briefly. Under `npm run dev` a remote `_self` link reaches the remote server.
- **Playwright can't see the frame's requests.** Chrome runs the sandboxed srcdoc frame out of process. Navigation is
  observed through the console and the CSP violation recorder. `frame.url()` misses navigation to an error page, so
  the tests assert that the body is visible.
- **The e2e CSP violation recorder accumulates across tests on one page.** An expected violation in one test fails
  `expectNoCspViolations` in the next unless it is cleared.
- **Node's `TextDecoder` throws on `x-user-defined`.** The mapping is applied to the label, before a decoder is built.
- **Python string literals in edit scripts wrote `﻿` as the real character**, which was the cause of F1.
- **One full-suite run failed one unidentified `toContainText` test.** The output had been filtered. Three later full
  runs passed, with their output kept.

## 5. What still stands

- **Accepted gaps:**
  - A `_self` link followed before the frame's own load fires, or right after Load more, stays navigated, because the
    parent can't tell which document loaded. Switching to Code and back restores the preview.
  - The response-only charset gate has no test (review F2). Removing it would decode `text/html` request bodies too.
  - Paged bodies take their charset from the first page only. A `<meta>` after 1024 bytes is ignored, as in browsers.
- **Load-bearing:**
  - `ownLoadPending` in `PreviewFrame` (`src/renderer/response/body-view.tsx`) is set in `useLayoutEffect` whenever
    the mount or the `srcdoc` changes. If a re-mount happens after every Load more, or the frame loops, look there
    first.
  - The `<base target="_blank">` prefix is what makes every link except `_self` inert. Don't reorder the prefix.
- **Tests that guard this:** `e2e/bodies.spec.ts` (six charset scenarios; the `_self` click and Enter scenarios
  check `data-spec-mark` to prove a re-mount happened) and `e2e/body-safety.spec.ts` (`expectPreviewInert`: the exact
  `/nav-self` 403 and the remote framing refusal). T1.8 and T2.9 in `test-strategy.md` name them.
- **Unchanged decoders:** Edit & resend, curl export and History search stay UTF-8.
