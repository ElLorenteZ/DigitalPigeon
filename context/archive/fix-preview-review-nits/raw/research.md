---
change_id: fix-preview-review-nits
produced-by: lz-research
questions: 4
updated: 2026-12-18
---

# Research: open review items of the HTML preview

## Questions asked
1. Where is a response body decoded to text, what charset information reaches that point, and what else consumes the
   decoded text? — **answered**
2. Which body markup can navigate the preview frame, and which browser mechanisms can stop it without parsing the
   body? — **partially** (what navigates: answered for the cases the spike ran; stopping it: unverified)
3. Which elements render `{testId}-error`, and which tests read that id? — **answered**
4. What unit does the cap count, and how is the capped note formatted? — **answered**

## Findings

### 1. Decoding, and the charset information available

**Answer:** Response and request bodies are shown through one decoder, `new TextDecoder('utf-8', { ignoreBOM: true })`
in `body-view.tsx`, used whole for an inline body and streaming per file for a paged one. `BodyText` already receives
the headers, so the Content-Type charset parameter is available there. No code parses that parameter today.
`TextDecoder` in Node 22.22.2 (the unit-test runtime) accepts the WHATWG legacy labels and decodes a multi-byte
character split across two `stream: true` calls.

**Evidence**
- `src/renderer/response/body-view.tsx:34` — `textDecoder()`: UTF-8, `ignoreBOM: true`.
- `body-view.tsx:160` — inline: `textDecoder().decode(bytes)`, memoized on `bytes`.
- `body-view.tsx:343,422` — paged: one `TextDecoder` per file in a ref; `decode(got.bytes, { stream: !last })`.
- `body-view.tsx:36-72` — `BodyText({ testId, body, headers, controls, preview })` calls `bodyKind(headers)` for
  both paths; the headers reach the decoder's component.
- `body-view.tsx:176,423` — the BOM note tests the decoded text for a leading U+FEFF (inline, and the first page).
- `src/core/body-format.ts:26` — `bodyKind` keeps only the media type (`split(';')[0]`); parameters are dropped.
- `src/core/multipart.ts:102-117` — `multipartBoundary` is the one Content-Type parameter parser (boundary only;
  handles quotes and case).
- Other decoders, not on the display path: `src/core/form-from-call.ts:30,104` (Edit & resend, request body, UTF-8),
  `src/core/curl.ts:35` (curl export, UTF-8 `fatal`), `src/core/saved-request-store.ts:314`,
  `src/core/call-store.ts:359` (History search over request bodies only), `src/core/multipart.ts:227,273`.
- `BodyText` call sites: `src/renderer/response/completion-view.tsx:117,206` (response, `preview`) and
  `src/renderer/response/request-as-sent.tsx:30` (request as sent, no `preview`).
- Ran in Node 22.22.2 (ICU 78.3): `windows-1252`, `shift_jis`, `euc-kr`, `gbk`, `utf-16le` construct; `iso-8859-1`
  and `latin1` construct as `windows-1252`; `bogus` and `replacement` throw `RangeError`; byte `0xE9` under
  `iso-8859-1` decodes to `é`; Shift_JIS `82 A0` split across two `stream: true` calls decodes to `あ`.

**Verified by:** reading; text search for `TextDecoder` and `charset`; ran `node -e` for the label checks.

**Confidence:** high for the code; medium for Chrome (the e2e browser), where the same WHATWG labels are expected but
were not run.

### 2. What navigates the preview frame, and what could stop it

**Answer:** With the `<base target="_blank">` prefix, a link without its own `target` becomes a popup that the sandbox
blocks, relative URL or not. The frame itself is navigated by a body link whose own `target` is `_self`. Production:
to the app's own origin (the page CSP's `default-src 'self'`, applied as `frame-src`, refuses other origins and shows
an error page). Under `npm run dev` (no page CSP) nothing limits the destination. The frame's own policy
(`PREVIEW_POLICY`) governs loads inside the frame, not the frame's own navigation. A later `<base target>` in the body
does not override the prefix. The sandbox has no token that forbids self-navigation. No mechanism was found in this
repository or the spike that stops a `target="_self"` link without reading the body.

**Evidence**
- `context/archive/html-response-preview/raw/spike-inert-frame.md:53` — `_blank`, `_top` and forms blocked; plain
  remote link navigated the frame (blocked by `default-src 'self'`, error page); relative link navigated it to the
  app origin. Run before the `<base>` prefix existed.
- `spike-inert-frame.md:57-59` — with `<base target="_blank">`, plain and relative links became blocked popups; an
  explicit `target="_self"` still navigated the frame; a second `<base target="_self">` did not override the first.
- `spike-inert-frame.md:60-62` — `frame-src 'none'`: srcdoc still renders; navigation is still refused into an error
  page.
- `src/renderer/response/preview-document.ts:6-7` — `PREVIEW_POLICY = "default-src 'none'; img-src data:; style-src
  'unsafe-inline'"`; inline styles are admitted, so the prefix can carry CSS.
- `src/renderer/response/body-view.tsx` `PreviewFrame` — `<iframe sandbox="" srcDoc=…>`, no `name`, no `onLoad`.
- `context/foundation/decisions/0005-response-bodies-render-only-in-a-sandboxed-srcdoc-frame.md:61` — the navigation is
  an accepted consequence; `context/archive/html-response-preview/raw/plan.md:46` — link rewriting rejected: "Needs
  the same parse step as sanitising."

**Verified by:** reading the spike record and the code. Nothing was run for this question.

**Confidence:** high for `_self` with the prefix (spike); low for everything under Unanswered.

### 3. `{testId}-error`

**Answer:** Three elements render `{testId}-error`. The boundary's replaces the body, so it never appears beside the
other two. The paged view's preview-join failure and its page-read failure can render together. Tests read the id in
three places, all in `bodies.spec.ts`.

**Evidence**
- `src/renderer/response/body-view.tsx:112` — `BodyBoundary` error (replaces its children).
- `body-view.tsx:485` — `PagedBodyText`, "Could not show the preview: …".
- `body-view.tsx:507` — `PagedBodyText`, failed read (`error` state, "Could not read the body: …" or "Could not show
  the body: …" from `setView`).
- `e2e/bodies.spec.ts:278,293` — the code-review-finding-1 scenario expects the read error text, then its absence on
  the next call; `e2e/bodies.spec.ts:835` — the 16 MiB cap scenario expects no `response-body-error`.

**Verified by:** text search.

**Confidence:** high.

### 4. The cap's unit

**Answer:** `PREVIEW_MAX_CHARS` is `16 * 1024 * 1024` and is compared with `String.length`, so the cap counts UTF-16
code units, not characters and not bytes. The note passes it to `sizeText`, a byte formatter, which prints
"16.0 MiB". The cap scenario asserts that text.

**Evidence**
- `src/renderer/response/preview-document.ts` — `PREVIEW_MAX_CHARS = 16 * 1024 * 1024`; `previewPages` sums
  `page.length` and slices by it.
- `src/renderer/response/body-view.tsx:493-494` — `Preview shows the first {sizeText(PREVIEW_MAX_CHARS)} of the page`.
- `src/renderer/text.ts:5-10` — `sizeText(bytes)`: B, KiB or MiB with one decimal.
- `e2e/bodies.spec.ts:829-830` — `toContainText('first 16.0 MiB')`.

**Verified by:** reading.

**Confidence:** high.

## What the code does not say

- The BOM note assumes UTF-8: it looks for a decoded U+FEFF. Under `windows-1252` the bytes `EF BB BF` decode to
  `ï»¿`, so the note would not appear and the three characters would be drawn. A UTF-16 body's BOM decodes to U+FEFF.
- `previewPages` slices by code units, so a cap can fall inside a surrogate pair and leave a lone surrogate at the end
  of the preview text.
- Decoding is per `BodyText`, which also serves the request body as sent. Charset decoding keyed only on the `html`
  kind would also change a `text/html` request body as sent, which `change.md` puts out of scope.
- The paged decoder is created on mount, before the first page is read. A charset taken from a `<meta charset>` in
  the body is known only after the first page arrives.

## Surprises

1. **A relative URL no longer navigates the frame.** `change.md` lists "`target="_self"` (or a relative URL)". With the
   `<base target="_blank">` prefix, a relative link without its own target is a blocked popup (spike 57-59). Only an
   explicit self-targeting `target` remains. Under `npm run dev`, a plain remote link is also a blocked popup; only an
   explicit `_self` link reaches a remote page.
2. **An unknown charset label throws.** `new TextDecoder('bogus')` throws `RangeError`. In `InlineBodyText` the
   decoder is built during render, so a throw reaches `BodyBoundary` and replaces the body with an error.
3. **`iso-8859-1` decodes as `windows-1252`** (WHATWG). Bytes 0x80–0x9F become Windows characters, not C1 controls.
   Browsers do the same.
4. **The cap counts UTF-16 code units.** Neither "MiB" nor "characters" describes it exactly.

## Prior art found

- `context/archive/html-response-preview/record.md` — sections 3 and 5: link rewriting rejected for needing a parse
  step; `target="_self"` navigation and UTF-8-only decoding accepted; the two nits listed as open. Still holds as the
  starting point.
- `context/archive/editor-and-formatting/record.md` — `DOMParser` rejected for parsing untrusted markup in the UI.
  Still holds; it bounds any link rewriting.
- ADR 0005 — the navigation is an accepted consequence. Changing it changes the ADR's consequences.

## Unanswered

- **A non-parsing way to stop self-navigation.** Candidates, none run:
  - the iframe's `load` event in the parent (fires on navigation; whether it fires for an error page is not checked);
  - CSS in the prefix such as `a, area { pointer-events: none }` (the body's own CSS can override it, and keyboard
    activation is untested);
  - CSP `navigate-to` (believed never shipped in Chrome; not checked).

  Settles with a spike in Google Chrome against the built app.
- **Other self-targets.** `target=""`, `target="_parent"` (the frame's parent is the top window) and a `target` naming
  the frame were not run in the spike.
- **Charset from `<meta>` vs header.** Which wins when both are present, and whether the plan prescans the body, is a
  product decision. That `<meta charset>` has no effect inside a srcdoc document comes from the code review; it was
  not run here.
- **Chrome's decoder labels** were checked in Node only.
