---
change_id: fix-preview-review-nits
status: draft
produced-by: lz-plan
created: 2026-12-18
updated: 2026-12-18
inputs: [change.md, research.md, spike-self-navigation.md]
revised: 2026-12-18 — revision 1 (lz-plan-review, REVISE: the _self navigation's request vs body-safety's console rules); see Revision 1 at the end
---

# Plan: Fix the open review items of the HTML preview

## Approach

Three independent slices, each shippable alone:

1. **The two code-review nits.** The paged view's preview failure gets its own test id, `{testId}-preview-error`
   (`body-view.tsx:485`). The read error keeps `{testId}-error` (`:507`), which tests read
   (`e2e/bodies.spec.ts:278,293`). The capped note states the limit in characters, not through `sizeText` (a byte
   formatter, `src/renderer/text.ts:5-10`): "Preview shows the first 16,777,216 characters of the page; Code shows
   the rest." The number is formatted with a fixed locale (`toLocaleString('en-US')`), so the note and its test read
   the same on every machine (`body-view.tsx:519` uses the browser's locale, which varies). The limit is counted as
   `String.length`, UTF-16 code units (research 4); "characters" is the reader's word for it.
2. **Charset decoding for an HTML response body.** A pure function picks the encoding the way browsers do (author's
   answer, 2026-12-18):
   - a byte order mark at the start of the bytes;
   - else the Content-Type `charset` parameter;
   - else a `<meta charset>` or `<meta http-equiv="Content-Type" content="…charset=…">` within the first 1024 bytes;
   - else UTF-8.

   A declared label `TextDecoder` does not know (it throws `RangeError`, research surprise 2, spike B) falls back to
   UTF-8, and a note on the body names the label. The chosen encoding replaces the UTF-8 decoder for `html` response
   bodies only: inline bodies decode whole; paged bodies create their streaming decoder when the first page arrives,
   because the `<meta>` scan needs its bytes (research, "What the code does not say"). Code and Preview show the same
   decoded text. Request bodies as sent, and JSON, XML and plain bodies, keep UTF-8 (`change.md` boundary).
3. **Restore the preview after a `target="_self"` navigation** (author's answer, 2026-12-18; spike G2). The parent
   watches the frame's `load` events:
   - a load that follows a `srcdoc` the app set (first mount, or a paged body's new pages) is the frame's own;
   - any other load is a navigation by the body, and the frame is re-mounted with the same `srcdoc`.

   This restores the preview after same-origin, remote and error-page navigations, by mouse or keyboard (spike). It
   does **not** prevent the request: an app page in production, any URL under `npm run dev`, and the other page is
   visible briefly. Nothing parses the body, so ADR 0005's decision and its "nothing parses untrusted markup"
   rationale stand.

   A same-origin `target="_self"` link is therefore the one request from the frame that still reaches the app's
   server in production: a GET for a static path, sent from the sandboxed frame's opaque origin without the
   `SameSite=Strict` session cookie, so refused 403 like `/x` was (`html-response-preview`, Phase 4). T1.8 asserts it
   (Phase 3), and its coverage cell says so.

The spike narrowed item 3: only an explicit `target="_self"` navigates the frame. `target=""`, `_parent`, named
targets and links without a target are already blocked popups (spike surprise 1). A relative URL alone does not
navigate (research surprise 1).

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Rewrite `target="_self"` in the body before `srcdoc`, preventing the navigation | Parses untrusted markup in the UI, rejected in `html-response-preview` (`raw/plan.md:46`) and in `editor-and-formatting` (DOMParser); would need an ADR superseding 0005. Author chose restore (2026-12-18). |
| CSS `a, area { pointer-events: none }` in the prefix | Spike G1: Enter on a focused link still navigates, and the body's own `!important` rule undoes it. It would also stop the Cmd+click tabs the author accepted. |
| CSP `navigate-to 'none'` in the frame policy | Spike G3: Chrome 159 reports it as unrecognized and ignores it. |
| Charset from the Content-Type header only | Author chose header then `<meta>`: pages that declare their encoding only in `<meta>` would stay garbled. |
| Decode every body kind by its charset | `change.md` boundary: HTML bodies only. |
| Cap the preview by bytes so "MiB" is right | The cap exists to bound the joined string (`html-response-preview` code review 2), which is measured in code units; bytes would not bound it for multi-byte text. |

## Out of scope

- Preventing the `_self` request, or the brief view of the other page — restore only (author's answer).
- Charset decoding for request bodies as sent, and for JSON, XML or plain-text responses — `change.md` boundary.
- Edit & resend, curl export and History search decoders (`src/core/form-from-call.ts:30,104`, `curl.ts:35`,
  `call-store.ts:359`) — not display paths; unchanged.
- A cap that falls inside a surrogate pair (research, "What the code does not say") — not among the four items.
- A test-strategy row for mis-decoded bodies — no row names that risk; adding one is `lz-test-strategy`'s.
- Any production CSP change — `AGENTS.md`.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | Chrome's `TextDecoder` accepts the WHATWG labels, throws `RangeError` on unknown ones, and streams multi-byte characters across calls. | Phase 2's decoding or fallback misbehaves. | yes — **verified**, research (Node 22.22.2) and spike B (Chrome 159) |
| A2 | A navigation inside the sandboxed frame fires the iframe's `load` event in the parent, including to an error page, and a fresh `srcdoc` restores the body. | Phase 3 restores nothing. | yes — **verified**, spike G2 (direct attribute write, standalone page in Chrome 159) |
| A3 | In React, re-mounting the frame (a key change) reloads the same `srcdoc`, and a React `onLoad` on the iframe sees every load. | Phase 3 needs a direct attribute write through a ref instead. | no — not tried (spike, Not tried); fallback named |
| A4 | A paged body's `srcdoc` update (Load more) fires one `load` the component can attribute to itself, so it is not taken for a navigation. | Phase 3 re-mounts after every Load more, or loops. | no — Phase 3 scenario 3 checks it; fallback: re-mount on every `srcdoc` change, which treats every load after a mount as the frame's own |
| A5 | The first 1024 bytes hold the `<meta>` that declares the charset (the HTML prescan limit), and the first paged page (1 MiB) holds them. | A late `<meta>` is missed; UTF-8 is used. Matches browsers. | no |
| A7 | A same-origin `target="_self"` navigation from the sandboxed frame reaches the app's server without the session cookie and is refused 403 (as `GET /x` was); whether Chromium logs that refusal to the console for a frame navigation is unknown. | A 404 or a 200 instead means the cookie was sent or the path served; the request is still a static GET (ADR 0003: operations are `POST /api/*`). The console branch the scenario takes is recorded either way. | no — the 403 for a subresource is verified (`html-response-preview` Phase 4); the navigation case is checked in Phase 3 |
| A6 | A UTF-8 BOM is kept in the decoded text (the BOM note depends on it, `body-view.tsx:176,423`) when the BOM selects UTF-8. | The BOM note stops appearing for HTML bodies. | no — Phase 2 scenario 4 checks it |

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The preview failure has its own id; the capped note states characters | `body-view.tsx`, `e2e/bodies.spec.ts` | lz-build | `npm run test:e2e -- e2e/bodies.spec.ts`; red run |
| 2 | An HTML response shows in its declared charset in Code and Preview | `src/core/` (new charset module + test), `body-view.tsx`, `e2e/bodies.spec.ts` | lz-tdd (charset choice) then lz-e2e | `npm run test:unit`; `npm run test:e2e -- e2e/bodies.spec.ts` |
| 3 | A `target="_self"` navigation is undone: the preview shows the body again | `body-view.tsx`, `e2e/bodies.spec.ts`, `e2e/body-safety.spec.ts`, `context/foundation/test-strategy.md` | lz-e2e | `npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts`; red run |

Phases are independent; any order works. Test layers follow `context/foundation/test-strategy.md`: T1.8 (e2e) for
Phase 3; the charset choice is a pure function (unit) and its display is e2e, as T2.6 does for formatting.

### Phase 1 — the preview failure has its own id; the capped note states characters

**Changes:**
- `src/renderer/response/body-view.tsx:485`: `data-testid` `{testId}-preview-error`.
- `body-view.tsx:493-494`: the capped note reads "Preview shows the first {PREVIEW_MAX_CHARS, grouped} characters of
  the page; Code shows the rest." No `sizeText`.
- `e2e/bodies.spec.ts:829-830`: expects the new wording; `:835` also expects no `response-body-preview-error`.

**Verification:**

```
$ npm run test:e2e -- e2e/bodies.spec.ts
expected: all pass; the 16 MiB scenario reads "first 16,777,216 characters"
Red run: the note back to sizeText(PREVIEW_MAX_CHARS) → the cap scenario fails on the wording
```

The preview-join failure has no e2e trigger (it needs `previewPages` to throw); its id change is verified by reading
and `npm run typecheck`. Stated as such in the ledger.

**Done when:** the cap scenario passes with the new text and was seen red with the old one.

**Executor:** lz-build — a copy and id change.

### Phase 2 — an HTML response shows in its declared charset

**Changes:**
- New pure module in `src/core/` (for example `charset.ts`): `htmlCharset(headers, firstBytes)` returns the encoding
  label to decode with, where it came from (`bom` / `header` / `meta` / `default`), and the declared label when it was
  unknown. Content-Type parameter parsing follows `multipartBoundary` (`src/core/multipart.ts:102-117`: split on
  `;`, case-insensitive name, quotes). The `<meta>` scan reads the first 1024 bytes as latin1 and matches
  `<meta … charset=…>` and `http-equiv="Content-Type" content="…charset=…"`. Validation: `new TextDecoder(label)` in a
  `try`.
- `body-view.tsx`: `BodyText` (`:36-72`) already holds `headers`; it passes the Content-Type value (or the decoding
  inputs) to `InlineBodyText` and `PagedBodyText`, which today receive only `kind` (`:57-63`, `:49-56`). For an
  `html` body with `preview` (response bodies only), `InlineBodyText` decodes with the chosen label;
  `PagedBodyText` creates its decoder on the first page from `got.bytes`. Every other body keeps `textDecoder()`
  (`:34`). `ignoreBOM: true` stays.
- A note `{testId}-charset` when the declared label is unknown: "The body declares charset "{label}", which is not
  supported; shown as UTF-8."
- `e2e/bodies.spec.ts`: five scenarios. New scenarios find their History row by a URL unique to the run
  (`sendAndSeeRowFor`, lesson "Read History in a scenario only when the scenario controls what History lists").

**Verification:**

```
$ npm run test:unit
expected: charset tests — BOM over header over meta over default; header parameter quoted and unquoted, any case;
          both <meta> forms within 1024 bytes and not beyond; an unknown label → UTF-8 with the label reported;
          iso-8859-1 → windows-1252
$ npm run test:e2e -- e2e/bodies.spec.ts
expected: new scenarios —
  1. `text/html; charset=windows-1252` with byte 0xE9: Code shows "é", Preview's frame text holds "é"
  2. `text/html` with no charset, `<meta charset="shift_jis">` and Shift_JIS bytes for "あ": Code and Preview show "あ"
  3. `text/html; charset=bogus`: the body shows as UTF-8 and the `response-body-charset` note names "bogus"
  4. a UTF-8 BOM before a `charset=windows-1252` header: decoded as UTF-8, BOM note shown
  5. a paged (over 1 MiB) `windows-1252` body: the first and last lines show "é" in Code
Red runs: scenarios 1 and 5 with the UTF-8 decoder restored (U+FFFD); scenario 2 with the meta scan disabled
```

**Done when:** unit tests written first and seen red; the five e2e scenarios green, each seen red; existing body
scenarios and `body-safety.spec.ts` unchanged and green.

**Executor:** lz-tdd for `htmlCharset` (pure, specified by the order above); lz-e2e for the display.

### Phase 3 — a `target="_self"` navigation is undone

**Changes:**
- `body-view.tsx` `PreviewFrame`: an `onLoad` handler. A load after a `srcdoc` the component set counts as its own;
  any other load re-mounts the frame (a generation key), which loads the same `srcdoc`. A paged body's new `srcdoc`
  marks the next load as its own (A4). If A3 fails, a direct `srcdoc` write through a ref replaces the re-mount.
- `e2e/bodies.spec.ts`: three scenarios; History rows found by a URL unique to the run (`sendAndSeeRowFor`).
- `e2e/body-safety.spec.ts`: the T1.8 body gains `<a id="self" target="_self" href="/nav-self">` and a remote
  `target="_self"` link to the capture server.
  - **Order and frame handle.** `expectPreviewInert` takes the `Frame` once (`body-safety.spec.ts:191`) and uses it
    after each click (`:208`, `:226-227`). A re-mount detaches that `Frame`. The `_self` clicks run after every
    existing check, and the frame is re-acquired (`contentFrame()` of the element again) after each reset before
    `frame.url()` or `frameFlag` is read.
  - **After each `_self` click:** the body's `follow-me` text is visible again; the re-acquired frame's URL is
    `about:srcdoc`; both flags `null`; no new page; the top URL unchanged.
  - **The same-origin request (A7).** The capture of the remote link shows no request (the page CSP refuses it). The
    same-origin click sends `GET /nav-self` to the app's server, refused 403. If Chromium logs that refusal, the
    console holds exactly one error at `${origin}/nav-self`. The console rules (`:176` excludes only
    `about:srcdoc`; `:251` fails on any app-origin error) exclude exactly that URL, and the scenario asserts the
    error is there, so the exclusion cannot hide anything else. If Chromium logs nothing for a frame navigation's
    error status, the scenario asserts no app-origin error, and the ledger records which held. Either way, every
    other app-origin error still fails.
- `context/foundation/test-strategy.md`: T1.8's cell, "Not observed: a navigation of the frame …", becomes the
  restore check, and states that a same-origin `target="_self"` link sends one GET to the app's server, refused
  without the session cookie; `revised:` line (lesson "Update a test-strategy row's coverage cell").

**Verification:**

```
$ npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts
expected: new scenarios —
  1. inline HTML body with a same-origin target="_self" link: click → preview shows the body again
  2. the same with Enter on the focused link
  3. paged HTML body in Preview: Load more twice re-renders (FIRST-MRK visible, partial note updates) with no
     re-mount loop — the frame element is the same before and after each Load more
  body-safety: the two _self clicks restore the preview; all earlier assertions hold
Red run: onLoad handler removed → scenario 1 and body-safety fail on the body text
```

**Done when:** green 3 times; the red run recorded; T1.8 row updated.

**Executor:** lz-e2e — load events and re-mounts are visible only in a browser.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| The `_self` request still reaches the app (production) or any server (dev) | certain, by design | low — the frame is sandboxed and inert; the request is a GET without the session cookie | Stated in Approach and Out of scope; restore only; T1.8 asserts the one app-origin request (A7) |
| A console exclusion for `/nav-self` hides a real app error | low | medium — T1.8's console net widens | Exact URL only, and the scenario asserts the excluded error exists |
| A load is misattributed, so a paged Load more re-mounts or loops | low | medium — flicker or a stuck frame | A4; Phase 3 scenario 3 |
| A wrong `<meta>` match picks a wrong encoding | low | low — text garbled as today | Unit cases for both forms and the 1024-byte limit; header and BOM win |
| A legacy encoding shows a UTF-8 BOM-like sequence as text | low | low | BOM wins (scenario 4) |

## For the reviewer

- **Restore, not prevent (Phase 3).** The request is still made; a reviewer should attack whether a GET from the
  sandboxed frame to an app page has any side effect (ADR 0003: operations are `POST /api/*` with token and Origin).
- **ADR 0005 is not edited.** Its decision (sandboxed srcdoc frame, unchanged production CSP, nothing parses the body)
  stands; Phase 3 shortens one accepted consequence (the preview no longer stays replaced). No superseding ADR is
  planned for that.
- **A3 is untried in React.** The spike wrote the attribute directly; the fallback is named.
- **The BOM rule** (BOM wins over the header) follows the browsers' order; it was not asked of the author, and it
  keeps the existing BOM note meaningful.
- **No test-strategy row covers mis-decoding.** Phase 2's tests cover it without a row.

## References

- `src/renderer/response/body-view.tsx:34,160,176,343,422-423,485,493-494,507` — decoder, BOM, error ids, cap note
- `src/core/multipart.ts:102-117` — the parameter parser pattern
- `src/renderer/response/preview-document.ts` — `PREVIEW_MAX_CHARS`, `previewPages`, the prefix
- `e2e/bodies.spec.ts:278,293,829-835`; `e2e/body-safety.spec.ts` — the tests touched
- `context/changes/fix-preview-review-nits/research.md`, `spike-self-navigation.md` — evidence
- `context/archive/html-response-preview/record.md` — the accepted findings this change revisits

## Revision 1 (2026-12-18, after lz-plan-review: REVISE)

No phase has started; no phase was renumbered or dropped.

| Review finding | Resolution |
|---|---|
| Blocking: a same-origin `_self` click sends `GET /nav-self` to the app; body-safety fails on any app-origin console error (`:251`) and on anything not at `about:srcdoc` (`:176`) | Approach states it is the one frame request that reaches the app; A7 added; Phase 3 excludes exactly `${origin}/nav-self` and asserts the error is there, or asserts no app-origin error if none is logged, recording which; T1.8 cell states the request |
| A re-mount detaches the `Frame` that `expectPreviewInert` holds | Phase 3: the `_self` clicks run after every existing check, and the frame is re-acquired after each reset |
| `change.md` said "This change stops it" | Author approved a dated note: restore, not prevent; charset order recorded |
| "16,777,216" depends on the browser's locale | Phase 1 formats with `toLocaleString('en-US')` |
| `InlineBodyText` / `PagedBodyText` receive only `kind` | Phase 2 names `BodyText` passing the Content-Type value down |
| New scenarios could read History by position | Phases 2 and 3 name `sendAndSeeRowFor` and the lesson |

