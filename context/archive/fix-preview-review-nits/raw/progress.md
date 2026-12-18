---
change_id: fix-preview-review-nits
produced-by: lz-build
plan: plan.md
updated: 2026-12-18
---

# Progress: Fix the open review items of the HTML preview

## Phase 1 — the preview failure has its own id; the capped note states characters

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Changed**
- `src/renderer/response/body-view.tsx:485-486` — the preview-join failure paragraph's `data-testid` is
  `{testId}-preview-error` (comment: the read error below renders `{testId}-error` at the same time).
- `body-view.tsx:494-500` — the capped note reads "Preview shows the first
  {PREVIEW_MAX_CHARS.toLocaleString('en-US')} characters of the page; Code shows the rest."; `sizeText` no longer
  used there (comment states why).
- `e2e/bodies.spec.ts` (16 MiB cap scenario) — `toHaveText('Preview shows the first 16,777,216 characters of the
  page; Code shows the rest.')`; also expects no `response-body-preview-error`.

**Verification**

```
# Red: test changed first, code unchanged (count of the old note: grep -cF 'sizeText(PREVIEW_MAX_CHARS)' → 1)
$ npm run test:e2e -- e2e/bodies.spec.ts -g "larger than 16 MiB"        (✓ built in 716ms)
  ✘  1 e2e/bodies.spec.ts:798:5 › Preview of a paged HTML response larger than 16 MiB renders its first 16 MiB and says Code shows the rest
    Expected: "Preview shows the first 16,777,216 characters of the page; Code shows the rest."
    Received: "Preview shows the first 16.0 MiB of the page; Code shows the rest."

# Green:
$ npm run typecheck → exit 0
$ npm run lint      → exit 0
$ npm run test:e2e -- e2e/bodies.spec.ts                                 (✓ built in 639ms)
  22 passed (35.2s)
```

PASS — the note's wording seen red with the old text and green with the new; the bodies file passes.
The preview-error id has no e2e trigger (`previewPages` cannot be made to throw without a test hook); it is verified
by reading (`body-view.tsx:486`) and typecheck, as the plan states.

**Drift:** decision — the plan's red run restores `sizeText` after the change; the test was changed first and run
against the unchanged code instead, which shows the same failure before the change exists.

## Phase 2 — an HTML response shows in its declared charset

- **Executor:** lz-build → routed to lz-tdd, then lz-e2e
- **Status:** in-progress

**Routed:** `htmlCharset` is a pure function whose behaviour the plan specifies (BOM, then header, then `<meta>`
within 1024 bytes, then UTF-8; unknown labels fall back), so its tests are written first: `/lz-tdd
fix-preview-review-nits`. The display in Code and Preview is observable only in a browser: `/lz-e2e`.

## Phase 3 — a `target="_self"` navigation is undone

- **Executor:** lz-build → routed to lz-e2e
- **Status:** in-progress

**Routed:** load events, re-mounts and T1.8 are observable only in a browser against the built UI
(`test-strategy.md` T1.8: e2e). Run `/lz-e2e fix-preview-review-nits` after Phase 2, or before it: the phases are
independent.

## Phase 2 — an HTML response shows in its declared charset

- **Executor:** lz-tdd (the `htmlCharset` part) → display routed to lz-e2e
- **Status:** in-progress
- **Started:** 2026-12-18
- **Finished:** —

**Changed**
- `src/core/charset.test.ts` (new) — 9 cases: nothing declared → UTF-8 (`default`); Content-Type `charset` quoted or
  not, any case, among other parameters; `iso-8859-1` → `windows-1252`; `<meta charset>` and `http-equiv`
  `content="…charset=…"` within 1024 bytes; not beyond; a `<meta>` declaring UTF-16 → UTF-8; header over `<meta>`;
  a UTF-8 / UTF-16LE / UTF-16BE byte order mark over header and `<meta>`; an unknown label from the header or the
  `<meta>` → UTF-8 with the label in `unknown`.
- `src/core/charset.ts` (new) — `htmlCharset(headers, firstBytes)` returning `{ encoding, source, unknown }`. The
  header parameter is parsed as `multipartBoundary` parses its boundary (`src/core/multipart.ts:102-117`); the
  `<meta>` scan reads the first 1024 bytes as latin1 with one regular expression; labels are resolved and validated
  through `new TextDecoder(label).encoding` in a `try`.

**Cycle (red → green)**

```
$ npx vitest run --project unit src/core/charset.test.ts        # red: stub returning { utf-8, default, null }
     × the Content-Type charset parameter, quoted or not, in any case
     × labels resolve as browsers resolve them: iso-8859-1 is windows-1252
     × a <meta charset> or http-equiv Content-Type within the first 1024 bytes, when the header names none
     × a <meta> declaring UTF-16 means UTF-8, as browsers read it
     × the header wins over a <meta>
     × a byte order mark wins over the header and the <meta>
     × a declared label no decoder knows is reported, and the body is read as UTF-8
      Tests  7 failed | 2 passed (9)
$ (after the implementation)
      Tests  9 passed (9)
```

The two cases green on the stub ("with nothing declared, the body is UTF-8" and "a <meta> beyond the first 1024
bytes is not read") pin today's behaviour, which the change keeps. No refactor step.

**Verification (the unit part of the plan's Phase 2 verification)**

```
$ npm run typecheck → no errors
$ npm run lint      → exit 0
$ npm run test:unit →  Tests  608 passed (608)
```

PASS for the unit criterion. Phase 2 is not done: the decoding in `body-view.tsx` and the five e2e scenarios are
routed to lz-e2e (`/lz-e2e fix-preview-review-nits`).

**Drift:** decision — the plan does not say what a `<meta>` declaring UTF-16 means; the function reads UTF-8, as the
HTML encoding sniffing algorithm does (a `<meta>` readable as ASCII cannot be UTF-16). One test pins it.

## Phase 2 — an HTML response shows in its declared charset

- **Executor:** lz-e2e (the display, after the lz-tdd `htmlCharset` cycle above)
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Risk:** a user opening an HTML response from a server that sends windows-1252, Shift_JIS or another legacy
encoding sees U+FFFD where the page's text should be, in Code and in Preview, or a body over 1 MiB decodes its
later pages differently from its first. Only the rendered editor and frame show it.

**Changed**
- `src/renderer/response/body-view.tsx` — `decoderFor(htmlContentType, firstBytes)` returns a `TextDecoder`
  (`ignoreBOM: true`) for the encoding `htmlCharset` picks, or `textDecoder()` when `htmlContentType` is `null`, plus
  any unknown label. `BodyText` computes `kind` once and `htmlContentType` (the Content-Type value, only for an `html`
  body with `preview`, so response bodies only) and passes it to both views. `InlineBodyText` decodes through it in
  its memo (keyed on `bytes` and the Content-Type string). `PagedBodyText`'s decoder ref starts `null` and is created
  from the first page's bytes. `readNext` gains `htmlContentType` as a dependency. New `CharsetNote`
  (`{testId}-charset`): 'The body declares charset "{label}", which is not supported; shown as UTF-8.'
- `e2e/bodies.spec.ts` — `type Locator` import; helpers `sendHtmlBytes` (raw bytes, row found by its run's unique
  URL) and `previewText`. Five scenarios: windows-1252 header ("café" in Code and Preview); Shift_JIS declared only
  in `<meta>` ("あ" in both); `charset=bogus` (UTF-8 text, note names "bogus"); UTF-8 BOM with a windows-1252 header
  (UTF-8 text, BOM note, no charset note); paged ~2.5 MiB windows-1252 body read to its end (second line
  `<p>é0000001</p>`, last line `<p>éINAL-MRK</p>`).

**Verification**

```
# Red, before body-view.tsx changed (scenarios written first):
$ npm run test:e2e -- e2e/bodies.spec.ts -g "windows-1252|<meta>|no decoder knows|byte order mark wins"   (✓ built in 694ms)
  ✘  1 … an HTML response declared windows-1252 shows "é" in Code and Preview
    Expected: "<p>café</p>"   Received: "<p>caf�</p>"
  ✘  2 … an HTML response whose charset is declared only in a <meta> is read in it
    Expected: "<meta charset=\"shift_jis\"><p>あ</p>"   Received: "<meta charset=\"shift_jis\"><p>��</p>"
  ✘  3 … an HTML response declaring a charset no decoder knows is shown as UTF-8, and says so
    waiting for getByTestId('result').getByTestId('response-body-charset')
  ✓  4 … a UTF-8 byte order mark wins over a declared windows-1252, and the byte order mark note stays
  ✘  5 … a paged HTML response declared windows-1252 shows "é" on its first and last lines in Code
    Expected: "<p>é0000001</p>"   Received: "<p>�0000001</p>"

# Scenario 4 passed before the change (UTF-8 everywhere); red run with the BOM rule disabled in htmlCharset:
mutated count: 1
$ npm run test:e2e -- e2e/bodies.spec.ts -g "byte order mark wins"       (✓ built in 673ms)
  ✘  1 e2e/bodies.spec.ts:904:5 › a UTF-8 byte order mark wins over a declared windows-1252, and the byte order mark note stays
    Expected: "<p>é</p>"
restored count: 0 (charset.ts restored from a copy)

# Green (rebuilt after the restore):
$ npm run typecheck → exit 0     $ npm run lint → exit 0
$ npm run test:unit →  Tests  608 passed (608)
$ npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts       (✓ built in 498ms)
  31 passed (40.3s)
$ for i in 1..3: npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts
  31 passed (39.7s) / 31 passed (38.4s) / 31 passed (39.6s)
```

PASS — each of the five scenarios seen red (four before the code, one with its rule removed), green 4 times; the
earlier body scenarios and `body-safety.spec.ts` unchanged and green.

**Drift:** decision — the plan's red runs restore the UTF-8 decoder or disable the `<meta>` scan after the change;
scenarios 1, 2 and 5 were run against the code before the change instead, which shows the same failures (U+FFFD).
`decoderFor` receives the Content-Type string rather than the header rows, so the inline memo does not depend on
the identity of the headers array the 2 s status poll re-creates.

## Phase 3 — a `target="_self"` navigation is undone

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Risk (T1.8, e2e against the built UI):** a body's `target="_self"` link replaces the preview with an app page, an
error page or (under `npm run dev`) a remote page, and the user keeps seeing it; or the guard mistakes a paged body's
Load more for a navigation and re-mounts or loops.

**Changed**
- `src/renderer/response/body-view.tsx` `PreviewFrame` — `key={mount}` and `onLoad`. A `useLayoutEffect` sets
  `ownLoadPending` when the mount or the `srcdoc` changes; a load with it set clears it; any other load increments
  `mount`, re-mounting the frame with the same `srcdoc`. Boolean, not a counter: several `srcdoc` changes before one
  load collapse into one. `useLayoutEffect` imported.
- `e2e/bodies.spec.ts` — `settle` imported; `SELF_PAGE`; scenarios: `_self` click restores the body; `_self` with
  Enter restores it; paged Preview, two Load more, the frame element keeps a `data-spec-mark` (no re-mount).
- `e2e/body-safety.spec.ts` — the T1.8 HTML body gains `#self-app` (`/nav-self`) and `#self-remote` (capture server)
  `target="_self"` links. After every earlier check, each is clicked; the body's `follow-me` is visible again, the
  frame is re-acquired (`about:srcdoc`, flags `null`), no page opened, top URL unchanged. No capture request for
  `/self-remote`. App-origin console errors equal exactly one: `Failed to load resource: the server responded with a
  status of 403 (Forbidden)` at `${origin}/nav-self` (A7). The remote refusal is asserted exactly: CSP recorder
  `['frame-src blocked <capture origin>']` and one console error with no URL starting `Framing '<capture origin>/'
  violates …`; the recorder is then cleared. The test's console rule excludes `about:srcdoc`, exactly
  `${origin}/nav-self`, and the asserted framing message; `cspViolations` imported.
- `context/foundation/test-strategy.md` — T1.8 cell: the "Not observed" sentence replaced by the restore check and
  the two navigations' asserted traces; new `revised:` line.

**Verification**

```
# Red, before PreviewFrame changed (scenarios written first):
$ npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts -g "target=\"_self\"|same frame|text/html"   (✓ built in 661ms)
  ✘  … a target="_self" link clicked in Preview leaves the preview showing the body
  ✘  … a target="_self" link activated with Enter leaves the preview showing the body
  ✓  … Load more in a paged Preview re-renders in the same frame, with no re-mount       # guard: passes before
  ✘  … a text/html body holding markup shows as text, runs nothing and opens nothing
    Error: expect(locator).toBeVisible() failed   Error: element(s) not found      # the body after the _self click

# A7, observed after the change with a temporary probe (removed; grep -c PROBE → 0):
  app-origin errors: [{"text":"Failed to load resource: the server responded with a status of 403 (Forbidden)","url":"http://127.0.0.1:56452/nav-self"}]
  CSP recorder: ["frame-src blocked http://127.0.0.1:57309"]; one console error, url "", "Framing 'http://127.0.0.1:57309/' violates …"

# Red R1 — onLoad={onLoad} removed (count 0), rebuilt:
  ✘  … a target="_self" link clicked in Preview leaves the preview showing the body
  ✘  … a target="_self" link activated with Enter leaves the preview showing the body
  ✘  e2e/body-safety.spec.ts:121:7 › a text/html body holding markup …
    Error: expect(locator).toBeVisible() failed   Error: element(s) not found
restored onLoad count: 1

# Red R2 — a srcdoc change no longer marks the next load as own (`if (last?.mount !== mount) { // RED-RUN`), count 1, rebuilt:
  ✘  e2e/bodies.spec.ts:970:5 › Load more in a paged Preview re-renders in the same frame, with no re-mount
    Error: expect(locator).toBeVisible() failed   Expected: visible   Received: hidden
  (failed on the frame text during the re-mount the mutation causes, before the mark check)
restored count: 0

# Green (rebuilt after the restores):
$ npm run typecheck → exit 0     $ npm run lint → exit 0
$ npm run test:unit →  Tests  608 passed (608)
$ npm run test:e2e
  246 passed (3.9m)
$ for i in 1..3: npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts
  34 passed (43.7s) / 34 passed (44.2s) / 34 passed (46.2s)
```

PASS — the restore seen red without its handler and green with it; the paged guard seen red with its rule removed;
A7 resolved (Chromium logs the 403 at the navigation's URL); full suite green.

**Drift:** decision — the plan's body-safety treatment covered the same-origin navigation's console error only. The
remote `target="_self"` link, refused by the page CSP, also produces a `frame-src` violation on the app's page and a
console error with no URL. Both are asserted exactly and then excluded or cleared, following the plan's rule for
`/nav-self` (exact match, existence asserted). Clearing the recorder after the assertion keeps
`expectNoCspViolations` meaningful for the later tests on the same page.

## Review fix — `review.md` F1 (fix now)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Changed**
- `src/renderer/response/preview-document.ts:14` and `src/renderer/response/preview-document.test.ts:25,28,32` — five
  literal U+FEFF characters (the review counted four; line 32 holds two) replaced by `﻿` escapes with
  `perl -pi -e 's/\xEF\xBB\xBF/\\uFEFF/g'`, which writes the six ASCII characters. Behaviour unchanged.

**Verification**

```
before: 5 literals
after: 0 literals
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support | wc -l      # the standing rule's check
       0            (and 0 again after npm run lint:fix: oxfmt keeps the escapes)
$ npx vitest run --project unit src/renderer/response/preview-document.test.ts
      Tests  7 passed (7)
$ npm run typecheck → exit 0     $ npm run lint → exit 0
$ npm run test:unit →  Tests  608 passed (608)
$ npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts
  34 passed
```

PASS — the lesson's check prints nothing; tests that exercise the BOM strip pass unchanged.

**Drift:** decision — outside the plan's phases: a pre-existing violation in `preview-document.ts` (on `main` since
`ca592ed`), fixed here by the author's choice in `review.md` F1.

## Review fixes — `/code-review` findings 1, 2, 3 and 5

- **Executor:** lz-build (findings 1–3 test-first in `htmlCharset`)
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

Author's instruction (2026-12-18): "go ahead, fix 1, 2, 3 and 5, accept 4".

**Findings and outcome**
1. *An unknown Content-Type charset stops the `<meta>` scan* (important). Fixed: an unknown header label is skipped,
   as browsers skip it, and kept in `unknown` for the note; the `<meta>` is then read; UTF-8 is the last fallback.
   This also changes the plan's rule "an unknown label falls back to UTF-8" (see Drift).
2. *The `<meta>` scan matches inside comments and in any `content=`* (nit). Fixed: comments are removed from the first
   1024 bytes before scanning; attributes are read per `<meta>` tag; a `charset` attribute counts, and `charset=` in
   `content` counts only with `http-equiv` Content-Type, in either attribute order.
3. *`<meta charset="x-user-defined">`* (nit). Fixed: read as windows-1252, applied to the label (Node's `TextDecoder`
   throws on `x-user-defined`; found in the green step).
4. *Load more then a quick `_self` click can leave the preview on the navigated page* (nit). **Accepted** (author):
   needs a click within a page load; switching to Code and back restores it; the suggested `location.href` check
   cannot work (the sandboxed frame's origin is opaque, so reading its location throws even for `about:srcdoc`).
5. *A changed Content-Type value re-runs the read effect* (nit). Fixed: `PagedBodyText` reads `htmlContentType`
   through `contentTypeRef`; `readNext`'s dependencies are back to `[file.fileId, file.length]`.

**Changed**
- `src/core/charset.ts` — rewritten `htmlCharset` (skip unknown header label, carry `unknown`; per-tag attribute
  parsing with comments removed; `metaLabel` maps `x-user-defined` → `windows-1252`; `META_OVERRIDES` keeps
  UTF-16 → UTF-8).
- `src/core/charset.test.ts` — the unknown-label case now expects `source: 'default'` (the body comes from the
  fallback); four new cases: unknown header with a known `<meta>`; a `<meta>` in a comment; `charset=` in a
  description `content` ignored and in reversed-order `http-equiv` used; `x-user-defined`.
- `src/renderer/response/body-view.tsx` — `contentTypeRef` in `PagedBodyText`.

**Verification**

```
# Unit red (the five new or changed cases against the previous htmlCharset):
$ npx vitest run --project unit src/core/charset.test.ts
     × a declared label no decoder knows is reported, and the body is read as UTF-8
     × an unknown header label is reported, and a known <meta> is still used, as browsers do (code review)
     × a <meta> inside a comment is not read (code review)
     × charset= inside content counts only with http-equiv="Content-Type", in either attribute order (code review)
     × a <meta> declaring x-user-defined means windows-1252, as browsers read it (code review)
      Tests  5 failed | 8 passed (13)
# First green attempt: x-user-defined still failed (Node: new TextDecoder('x-user-defined') throws); fixed by mapping the label.
      Tests  13 passed (13)

$ npm run typecheck → no errors    $ npm run lint → exit 0
$ npm run test:unit →  Tests  612 passed (612)
$ npm run test:e2e                     # full suite, first run
    Error: expect(locator).toContainText(expected) failed
  1 failed
  245 passed (4.0m)
  (the failing test's name was not captured: the output was filtered to summary lines)
$ npx playwright test                  # second full run
  246 passed (3.9m)
$ npx playwright test > full-run.txt   # third full run, unfiltered output kept
  246 passed (3.9m)
$ for i in 1..3: npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts
  34 passed (43.2s) / 34 passed (41.3s) / 34 passed (44.6s)
```

PASS, with one unexplained failure: one of three full-suite runs failed one test on a `toContainText`, unidentified
because the output was filtered (the 2026-12-13 observation-log entry describes this mistake). The two runs after it
passed all 246, and the two specs this change touches passed every run. Fix 5 has no test: the Content-Type of a
stored file does not change in the app, so no scenario can make it change; verified by reading
(`body-view.tsx:425-426,506`) and typecheck.

**Drift:** decision — the plan (and the author's planning answer) said an unknown declared label falls back to UTF-8;
it now falls through to the next source first (header → `<meta>` → UTF-8), as browsers do, by the author's
instruction on code-review finding 1. The note is still shown whenever a declared label is unknown.

## Review fixes — second `/code-review` findings 1 and 4

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

Author's choice (2026-12-18): fix 1 and 4; accept 2 and 3.

**Findings and outcome**
1. *The charset note says "shown as UTF-8" when a `<meta>` charset was used after a skipped header label*
   (important; introduced by the previous round's fix 1). Fixed: the note names the decoder's encoding.
2. *A `_self` link followed before the frame's own load fires is not undone* (important). **Accepted** (author), as
   the previous round's finding 4: the parent cannot tell which document loaded (opaque origin); it needs a click
   while a large body is still loading; switching to Code and back restores the preview.
3. *No cap on re-mounts* (nit). **Accepted** (author): a loop would show in every Preview scenario at once, and none
   does in Chrome 159; a cap could stop legitimate restores after repeated clicks.
4. *The `_self` click and Enter scenarios pass even if the link never navigates* (nit). Fixed: each marks the frame
   element before the action and asserts the mark is gone after it (the re-mount replaced the element).

**Changed**
- `src/renderer/response/body-view.tsx` — `CharsetNote` takes `encoding` and reads "… which is not supported; shown
  as {ENCODING}."; `InlineBodyText`'s memo returns `decoder.encoding`; `PagedBodyText` keeps `{ unknown, encoding }`
  in state (`charsetNote`).
- `e2e/bodies.spec.ts` — new scenario "an unsupported header charset is skipped for a <meta> charset, and the note
  names the encoding used" (`charset=bogus` + `<meta charset="shift_jis">`: "あ", note "… shown as SHIFT_JIS.");
  the two `_self` scenarios assert the element's `data-spec-mark` is gone.

**Verification**

```
# Red, finding 1 (before body-view.tsx changed):
$ npm run test:e2e -- e2e/bodies.spec.ts -g "skipped for a <meta>|target=\"_self\"|no decoder knows"   (✓ built in 719ms)
  ✘  … an unsupported header charset is skipped for a <meta> charset, and the note names the encoding used
    Expected: "The body declares charset \"bogus\", which is not supported; shown as SHIFT_JIS."
    Received: "The body declares charset \"bogus\", which is not supported; shown as UTF-8."
  ✓  … a target="_self" link clicked in Preview …        ✓  … activated with Enter …   (the re-mount already happens)

# Red, finding 4 — the test page's link made inert (target="_blank", a blocked popup), count 1; spec-only, no rebuild:
$ npx playwright test e2e/bodies.spec.ts -g "target=\"_self\""
  ✘  … a target="_self" link clicked in Preview leaves the preview showing the body
  ✘  … a target="_self" link activated with Enter leaves the preview showing the body
    Expected: not "before"   Received: "before"
    > 979 |   await expect(element).not.toHaveAttribute('data-spec-mark', 'before');
    > 995 |   await expect(element).not.toHaveAttribute('data-spec-mark', 'before');
restored count: 1

# Green:
$ npm run typecheck → no errors    $ npm run lint → exit 0
$ npm run test:unit →  Tests  612 passed (612)
$ npm run test:e2e > full-run2.txt   (output kept)
  247 passed (3.9m)            # no ✘ in the file
$ for i in 1..3: npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts
  35 passed (46.3s) / 35 passed (44.2s) / 35 passed (43.6s)
```

PASS — both fixes seen red and green; the full suite passed with its output kept.

**Drift:** none beyond the review's dispositions.
