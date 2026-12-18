---
change_id: html-response-preview
produced-by: lz-e2e
plan: plan.md
updated: 2026-12-18
---

# Progress: Toggle an HTML response body between code and an inert rendered preview

## Phase 1 — The rule text permits exactly the sandboxed form

- **Executor:** lz-build (ADR recorded through `/lz-adr`)
- **Status:** done
- **Started:** 2026-12-17
- **Finished:** 2026-12-17

**Changed**
- `context/foundation/decisions/0005-response-bodies-render-only-in-a-sandboxed-srcdoc-frame.md` — new ADR, status
  `accepted`, deciders `author`. Accepted on the author's planning answer of 2026-12-17 ("Sandboxed frame + amend",
  recorded in `change.md` Notes). Permits exactly `<iframe sandbox="">` with no `allow-*` token, fed by `srcdoc`, with
  the `<base target="_blank">` prefix, under the unchanged CSP. Refines the clause of ADR 0002 and ADR 0003 without
  superseding them (`supersedes: null`; neither old ADR edited). Alternatives lifted from `plan.md`; consequences
  record spike surprises 1–4 and the modifier-click new tab.
- `AGENTS.md:15-19` — forbidden list keeps `dangerouslySetInnerHTML`, `innerHTML`, `webview`; replaces
  `<iframe srcdoc>` with "an `<iframe>` without `sandbox=""`, or one with any `allow-*` token"; names ADR 0005 as the
  one permitted form. "Never relax the production CSP" kept.
- `context/foundation/tech-stack.md:58` — the control "Never render response HTML as live DOM" gains the ADR 0005
  exception.

**Verification**

```
$ npm run lint
> oxlint && oxfmt --check
Checking formatting...
All matched files use the correct format.
Finished in 224ms on 155 files using 14 threads.
lint exit=0

$ grep -n "sandbox" AGENTS.md context/foundation/decisions/0005-*.md context/foundation/tech-stack.md
context/foundation/tech-stack.md:58:| … Never render response HTML as live DOM; the one exception is an `<iframe sandbox="">` with no `allow-*` token, fed by `srcdoc`, under the unchanged CSP (ADR 0005). …
AGENTS.md:16:  `webview`, an `<iframe>` without `sandbox=""`, or one with any `allow-*` token). Display them as text or in the
AGENTS.md:17:  editor. The one permitted rendered form is an `<iframe sandbox="">` fed by `srcdoc` under the unchanged CSP
context/foundation/decisions/0005-….md:35:A response body may be shown rendered in exactly one form: an `<iframe>` with `sandbox=""` and no `allow-*` token,
(and 7 further lines in the ADR)

$ bash ~/.claude/skills/lz-adr/scripts/adr.sh list
  0005-response-bodies-render-only-in-a-sandboxed-srcdoc-frame.md  [accepted]
```

PASS — lint exits 0 and the permitted form is named in all three files; AGENTS.md still forbids every other route.

**Drift:** none

## Phase 2 — An HTML response shows highlighted in Code, labelled HTML

- **Executor:** lz-build → routed to lz-tdd
- **Status:** in-progress

**Routed:** the plan assigns the `bodyKind` change to lz-tdd: `bodyKind` is a pure function with an existing unit
test (`src/core/body-format.test.ts:58`) that is turned red first. Run `/lz-tdd html-response-preview` for that part;
the Monaco import, `KIND_LABEL` entry and e2e token-span check that follow are lz-build's, after the red/green cycle.

## Phase 2 — An HTML response shows highlighted in Code, labelled HTML

- **Executor:** lz-tdd (the `bodyKind` part) → remainder back to lz-build
- **Status:** in-progress
- **Started:** 2026-12-17
- **Finished:** —

**Changed**
- `src/core/body-format.test.ts` — the `text/html` → `'raw'` pin (`:58`) became `'html'`; added
  `Text/HTML; charset=utf-8` under `content-type` → `'html'` and `application/xhtml+xml` → `'xml'` (`+xml` types stay
  XML); added `describe('html')`: text passes through unchanged across pieces.
- `src/core/body-format.ts` — `BodyKind` gains `'html'`; `bodyKind` returns it for a declared `text/html` only, after
  the XML checks; doc comment updated. `createFormatter` unchanged: `html` falls to the existing pass-through branch.

**Cycle (red → green)**

```
$ npx vitest run --project unit src/core/body-format.test.ts      # red, before body-format.ts changed
     × text/html under Content-Type is html
     × Text/HTML; charset=utf-8 under content-type is html
AssertionError: expected 'raw' to be 'html' // Object.is equality
      Tests  2 failed | 55 passed (57)

$ npx vitest run --project unit src/core/body-format.test.ts      # green
      Tests  57 passed (57)
```

The `application/xhtml+xml` case and the `html` pass-through case were green before the change: they pin behaviour
that must survive it (the `+xml` branch runs first; any kind other than json/xml passes through), not new behaviour.
No refactor step: the green change is three lines.

**Verification (partial — the lz-tdd part of the plan's Phase 2 verification)**

```
$ npm run test:unit
 Test Files  23 passed (23)
      Tests  592 passed (592)

$ npm run typecheck
src/renderer/response/completion-view.tsx(161,43): error TS7053: Element implicitly has an 'any' type because expression of type 'BodyKind' can't be used to index type '{ readonly json: "JSON"; readonly xml: "XML"; readonly raw: "Text"; }'.
```

PASS for the unit criterion (`text/html → 'html'`). Typecheck fails exactly where the plan predicts (`KIND_LABEL`,
`completion-view.tsx:12,161`); that entry, the Monaco HTML import, `BodyViewLabel` returning `null` for `html`, and
the e2e token-span check are wiring, routed back to lz-build. Phase 2 is not done until `npm run typecheck`,
`npm run test:e2e -- e2e/bodies.spec.ts` and `npm run test:e2e -- e2e/body-safety.spec.ts` pass.

**Drift:** none

## Phase 2 — An HTML response shows highlighted in Code, labelled HTML

- **Executor:** lz-build (the wiring after the lz-tdd `bodyKind` cycle above)
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Changed**
- `src/renderer/monaco.ts:14` — imports `monaco-editor/languages/definitions/html/register.js` beside the XML grammar;
  header and language comments name HTML.
- `src/renderer/response/completion-view.tsx:12-18` — `KIND_LABEL` gains `html: 'HTML'`, so the Body tab reads
  "Body HTML".
- `src/renderer/response/body-view.tsx:168-183` — `BodyViewLabel` returns `null` for `html` as well as `raw`; comment
  says why (no HTML formatter). `languageOf('html')` is `'html'` through the existing mapping, unchanged.
- `e2e/bodies.spec.ts:513` — new scenario: a `text/html; charset=utf-8` response `<p class="a">hi</p>` shows that text
  in the editor, the Body tab reads "Body HTML", the line holds more than one `.view-line span span`, and no Pretty
  button exists.

**Verification**

```
$ npm run test:e2e -- e2e/bodies.spec.ts -g "an HTML response shows highlighted"   # red run: html register import commented out
  ✘  1 e2e/bodies.spec.ts:513:5 › an HTML response shows highlighted in the editor, its Body tab reads HTML, and it has no Pretty / Raw switch (5.2s)
    Error: expect(received).toBeGreaterThan(expected)
    Expected: > 1
    Received:   1
  1 failed

(import restored; grep -c "RED-RUN" src/renderer/monaco.ts → 0)

$ npm run typecheck
typecheck exit=0
$ npm run test:unit
 Test Files  23 passed (23)
      Tests  592 passed (592)
$ npm run lint
lint exit=0
$ npm run test:e2e -- e2e/bodies.spec.ts
  ✓  11 e2e/bodies.spec.ts:513:5 › an HTML response shows highlighted in the editor, its Body tab reads HTML, and it has no Pretty / Raw switch (158ms)
  11 passed (13.3s)
$ npm run test:e2e -- e2e/body-safety.spec.ts
  ✓  1 e2e/body-safety.spec.ts:82:7 › a text/html body holding markup shows as text, runs nothing and opens nothing (362ms)
  4 passed (2.8s)
```

PASS — typecheck, unit, bodies e2e (10 existing + 1 new) and body-safety pass; the new token-span assertion was seen
red without the HTML grammar (one span) and green with it.

**Drift:** none

## Phase 3 — A response body under 1 MiB toggles Code ↔ Preview

- **Executor:** lz-build → routed to lz-e2e
- **Status:** in-progress

**Routed:** the plan assigns Phases 3, 4 and 5 to lz-e2e. The switch, the sandboxed frame, the viewport (T2.9) and the
inertness of Preview (T1.8, `context/foundation/test-strategy.md:50`: e2e against the built UI, because only the
production CSP shows whether script runs) are observable only in a browser. Run `/lz-e2e html-response-preview`.
Phases 3 and 4 land together: Phase 3 is not committed without Phase 4.

## Phase 3 — A response body under 1 MiB toggles Code ↔ Preview

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Risk (T2.9, and the frame's own shape):** a user switching an HTML response to Preview sees the page rendered in a
sandboxed frame and the body area stays in view; switching back shows the recorded text; the request body as sent
offers no Preview; the frame is never given an `allow-*` token; the frame is readable on the dark theme. Only a
browser shows the switch, the frame's content and the viewport (`test-strategy.md`: T2.9 e2e). Inertness is T1.8,
Phase 4.

**Changed**
- `src/renderer/response/body-view.tsx` — `View` is one union `'pretty' | 'raw' | 'code' | 'preview'` (plan: executor's
  choice); `defaultView(kind)` is `'code'` for `html`, else `'pretty'`, per body. New `PreviewFrame`:
  `<iframe sandbox="" srcDoc={'<base target="_blank">' + text} className="body-preview"
  data-testid="{testId}-preview" title="Rendered preview of the response body">`. `BodyText` takes `preview` (default
  `false`) and passes it to `InlineBodyText` only; in Preview the frame replaces `MonacoBody` (unmounted in Code, so a
  return re-mounts it). `BodyViewLabel` draws Code / Preview for `html` with `preview`, nothing for `html` without it
  or for `raw`, Pretty / Raw otherwise; buttons built from one table, same markup, `aria-pressed`, portal and `sr-only`
  sentence as before. File header comment names ADR 0005.
- `src/renderer/response/completion-view.tsx:121,210` — both response `BodyText` call sites pass `preview`;
  `request-as-sent.tsx` unchanged.
- `src/index.css:1077-1085` — `.body-preview`: block, full width, 20rem, the editor's border and radius, white
  background.
- `e2e/support.ts:72-81` — `showBodyView` accepts `'Code' | 'Preview'`.
- `e2e/bodies.spec.ts:555-643` — `sendHtml` helper and five scenarios: (1) opens in Code, Preview shows the heading
  and text in the frame with the editor gone, Code shows the text again; (2) T2.9: body area in view (ratio 0.9) after
  Preview, Code, Preview; (3) a POST with `Content-Type: text/html` shows its body in Request as sent with no switch,
  while the response in the same panel has exactly one Preview button; the header is removed in `finally`; (4) the
  frame's `sandbox` attribute is `""`; (5) the frame's computed `background-color` is `rgb(255, 255, 255)`.

**Verification**

```
# Red, before any implementation (scenarios written first; current build):
$ npm run test:e2e -- e2e/bodies.spec.ts -g "Code|Preview|preview frame"
  ✘  e2e/bodies.spec.ts:559:5 › an HTML response opens in Code, Preview shows it rendered, and Code shows the text again
    Locator: getByTestId('result').getByTestId('response-body-view')   Expected: "code"   Error: element(s) not found
  ✘  e2e/bodies.spec.ts:581:5 › T2.9 — switching an HTML response between Code and Preview keeps the body area in view
  ✘  e2e/bodies.spec.ts:623:5 › the preview frame carries an empty sandbox attribute (ADR 0005: no allow-* token)
  ✘  e2e/bodies.spec.ts:630:5 › the preview frame has a white background, …
    waiting for … getByRole('button', { name: 'Preview', exact: true })
$ npx playwright test e2e/bodies.spec.ts -g "Request as sent"
  ✘  … a request sent with Content-Type text/html shows no Code / Preview switch in Request as sent
    Locator:  getByTestId('call-panel').getByTestId('response-body-view')   Expected: 1   Received: 0

# Deliberate breaks after implementation (assertions that were red only for "frame absent" before):
.body-preview height 60rem:
  ✘  T2.9 — switching an HTML response between Code and Preview keeps the body area in view
    Received: viewport ratio 0.40416666865348816
sandbox="allow-scripts" and background removed:
  ✘  the preview frame carries an empty sandbox attribute …   Expected: ""   Received: "allow-scripts"
  ✘  the preview frame has a white background …   Expected: "rgb(255, 255, 255)"   Received: "rgba(0, 0, 0, 0)"
(both restored from a copy; grep shows sandbox="" at body-view.tsx:124 and background: #fff at index.css:1084)

# Green:
$ npm run typecheck        → exit 0
$ npm run lint             → exit 0
$ npm run test:unit        →  Tests  592 passed (592)
$ npm run test:e2e -- e2e/bodies.spec.ts
  ✓  12 e2e/bodies.spec.ts:559:5 › an HTML response opens in Code, Preview shows it rendered, and Code shows the text again (400ms)
  ✓  13 e2e/bodies.spec.ts:581:5 › T2.9 — switching an HTML response between Code and Preview keeps the body area in view (316ms)
  ✓  14 e2e/bodies.spec.ts:598:5 › a request sent with Content-Type text/html shows no Code / Preview switch in Request as sent (532ms)
  ✓  15 e2e/bodies.spec.ts:630:5 › the preview frame carries an empty sandbox attribute (ADR 0005: no allow-* token) (197ms)
  ✓  16 e2e/bodies.spec.ts:637:5 › the preview frame has a white background, so a page with none of its own is readable on the dark theme (129ms)
  16 passed (15.9s)
$ for i in 1..10: npx playwright test e2e/bodies.spec.ts
  16 passed ×10 (14.9s–15.4s)
$ npx playwright test e2e/body-safety.spec.ts
  4 passed (2.7s)   # text/html exercised in Code only; Preview coverage is Phase 4
```

PASS — all five scenarios green, each seen red; the full file ran 11 times clean after the flake fix below.

**Flake found and fixed:** before the fix, the T2.9 scenario failed 2 of 21 full-file runs (`viewport ratio
0.856`). A position probe showed every element above the body at the same height in passing and failing runs, and
the body box starting at top 498 instead of 452 in an 800 px viewport, before any switch; in passing runs Code and
Preview sat at the same position. The switch does not move the body; where the result lands after Send varies (cause
not identified). The scenario now scrolls the Code body into view and asserts ratio 0.9 before the first switch. The
JSON T2.9 scenario (`bodies.spec.ts:194`) asserts at 0.9 without that step and has the same exposure; not changed
(outside this phase).

**Notes**
- A paged (over 1 MiB) HTML response has no Code / Preview switch after this phase: `preview` reaches
  `InlineBodyText` only. Phase 5 adds it.
- The switch's read-out sentences are new copy: "Code: the recorded text; Preview shows it rendered, without scripts
  or remote content." / "Preview: rendered without scripts or remote content; Code shows the recorded text."
- Not committed: Phases 3 and 4 land together (plan).

**Drift:** decision — the plan's T2.9 scenario asserts the body area in view after each click; the scenario also
scrolls the Code body into view and asserts it before the first click, because the starting position varied between
runs independently of the switch (flake above). What the scenario checks after each click is unchanged.

## Phase 4 — Preview of the T1.8 body is inert, and the test shows it

- **Executor:** lz-e2e
- **Status:** blocked
- **Started:** 2026-12-18
- **Finished:** —

**Blocker:** one observation the plan prescribes cannot be made. The plan (Phase 4, A7) has the scenario "record
requests to the app's own server while Preview is shown and assert exactly one non-UI request, `GET /x`, answered 403
or 404; nothing else from the frame reaches the app's server". The request is made and refused, but no request
listener sees it: the sandboxed `srcdoc` frame runs out of process, and its traffic is not reported to the page.
Choosing how to observe it instead is a plan decision (`/lz-plan revise`).

**Changed (uncommitted, spec red at the one blocked assertion)**
- `e2e/body-safety.spec.ts` — `text/html` runs Code then Preview (table now lists views per type); its body
  (`htmlBody`) adds a stylesheet and an `<img>` on the capture server's origin and a link `#follow` to
  `${capture.url}/clicked`. The capture server answers `/markup` with the body and anything else with plain text, so
  the Cmd+click tab runs nothing. Console errors are recorded with `location().url`; the final check excludes
  `about:srcdoc` and exactly `${origin}/x`. New `expectPreviewInert`: starts recording app-origin non-`/api/`
  requests, chooses Preview, then asserts frame URL `about:srcdoc`; frame flag and top flag `null`; plain click on
  `#follow` → no new page, top URL and frame URL unchanged; Cmd+click → exactly one new page at `${capture.url}/clicked`
  with `window.opener === null`, closed afterwards, then app tab and frame unchanged and both flags `null`; no capture
  request for `/remote-css` or `/remote-img`; app-origin requests equal `['/x']` with status 403 or 404.
- `context/foundation/test-strategy.md` — not yet changed (T1.8 row waits for a green spec).

**Verification**

```
$ npm run test:e2e -- e2e/body-safety.spec.ts
  ✘  1 e2e/body-safety.spec.ts:116:7 › a text/html body holding markup shows as text, runs nothing and opens nothing (5.5s)
  ✓  2 … application/xml …   ✓  3 … application/json …   ✓  4 … text/plain …
    Error: expect(received).toEqual(expected) // deep equality
    - Array [ "/x", ]
    + Array []
    Timeout 5000ms exceeded while waiting on the predicate
      > 260 |       .toEqual(['/x']);
  1 failed
  3 passed
```

Every Preview assertion before line 260 passed in that run: the frame and top flags are `null`, a plain click opens
nothing and moves nothing, a Cmd+click opens one tab at the link's URL with `opener === null` (**A8 holds**), and no
request reached `/remote-css` or `/remote-img`.

**Diagnosis (temporary probes, removed; `grep -c PROBE e2e/body-safety.spec.ts` → 0)**

```
console error {"url":"about:srcdoc",…} Loading the stylesheet 'http://127.0.0.1:56185/remote-css' violates … "style-src 'self' 'unsa…
console error {"url":"about:srcdoc",…} Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed … (×4)
console error {"url":"about:srcdoc",…} Loading the image 'http://127.0.0.1:56185/remote-img' violates … "img-src 'self' data:"
console error {"url":"http://127.0.0.1:56187/x",…} Failed to load resource: the server responded with a status of 403 (Forbidden)
console error {"url":"about:srcdoc",…} Blocked opening 'http://127.0.0.1:56185/clicked' in a new window because the request was made in a sandboxed frame whose 'allow-popups' perm…
page.on('request'), context.on('request'), page CDP Network.requestWillBeSent  → no entry for /x
app.newCDPSession(<preview frame>)  → "own CDP session" (the frame is out of process)
```

- **A4 holds:** every message from the frame has `location().url === 'about:srcdoc'`.
- **A7, the path and the status:** confirmed by the console. `GET /x` is made and answered **403** (no session cookie),
  and Chromium reports the error at `http://127.0.0.1:<port>/x`.
- **A7, the observation route:** false. In @playwright/test 1.64.1 with Google Chrome, the sandboxed `srcdoc` frame is
  an out-of-process frame. Its requests reach neither `page.on('request')`, `context.on('request')` nor the page's CDP
  `Network` domain. A request the frame makes that **succeeds** (a static file, 200) would log nothing, so "nothing
  else from the frame reaches the app's server" cannot be shown by the console alone.

**Drift:** defect — the plan assumed Playwright's request recording observes the preview frame's requests to the app
server (Phase 4, A7). It does not: the frame is out of process. This invalidates the request-count assertion as
written, not the approach. Options for `/lz-plan revise`:
1. Assert from the console: exactly one error located at an app-origin URL, `${origin}/x`, reading "status of 403" or
   "404". This proves the one refused request. It does not prove that no other request from the frame succeeded; the
   T1.8 body holds no other relative URL, and `frame.url()` staying `about:srcdoc` shows no navigation.
2. Attach to the frame's own target before Preview is chosen (CDP auto-attach on the page session with
   `waitForDebuggerOnStart`, then `Network.enable` on the frame's session). This observes every request from the
   frame, but adds CDP wiring to `e2e/support.ts` that is not used anywhere else.
3. Observe on the app server: record non-API GETs in the e2e-launched server. This touches `src/server/`, outside the
   phase's files.
Red runs 1 and 2 and the T1.8 row wait for the revision.

## Phase 4 — Preview of the T1.8 body is inert, and the test shows it

- **Executor:** lz-e2e (resumed after plan revision 3)
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Risk (T1.8, `test-strategy.md:50`, e2e against the built UI):** a hostile HTML body shown in Preview runs script,
loads from a remote origin, opens a page or navigates the app or the preview on a plain click, or gives a
Cmd+click tab a handle on the app tab. Only the built UI carries the CSP; only a browser shows the frame's behaviour.

**Changed**
- `e2e/body-safety.spec.ts` — as in the blocked entry above, with the request-recording assertion replaced (revision
  3): `expectPreviewInert` now polls for exactly one console error located at `${origin}/x` and matches
  `/status of (403|404)\b/`. After the plain click and after the Cmd+click it also asserts the preview still shows
  `follow-me` (see Drift). The `Request` listener and import are removed.
- `context/foundation/test-strategy.md:3,27,50` — `updated:` 2026-12-18; a `revised:` line; T1.8's coverage cell
  names Preview, its observations, the excluded console errors and the stated gap (a successful request from the
  frame to the app's server is not observed).

**Verification**

```
$ npm run test:e2e -- e2e/body-safety.spec.ts
  ✓  1 e2e/body-safety.spec.ts:116:7 › a text/html body holding markup shows as text, runs nothing and opens nothing (782ms)
  ✓  2 … application/xml …   ✓  3 … application/json …   ✓  4 … text/plain …
  4 passed (3.7s)
$ for i in 1..5: npx playwright test e2e/body-safety.spec.ts
  4 passed (3.6s–3.7s) ×5

Red run 1 — `sandbox=""` removed from PreviewFrame:
  ✘  1 e2e/body-safety.spec.ts:116:7 › a text/html body …
    Error: expect(received).toHaveLength(expected)
    Expected length: 1
    Received length: 2
    > 206 |   expect(app.pages()).toHaveLength(pages);        # the plain-click no-new-page assertion
  (flags stayed null before line 206: the inherited CSP blocks the script without the sandbox, as the plan states)

Red run 2 — `<base target="_blank">` prefix removed:
  first attempt (spec as written to the plan):
  ✘  … (1.0m)   Error: locator.click: Target page, context or browser has been closed
    > 212 |   await preview.locator('#follow').click({ modifiers: ['Meta'] });
  frame.url() after the plain click still read about:srcdoc (line 208 passed); the test timed out at the Cmd+click
  because the frame no longer held the link. After adding the visible-preview assertion:
  ✘  1 e2e/body-safety.spec.ts:116:7 › a text/html body … (2.7s)
    Error: expect(locator).toBeVisible() failed   Error: element(s) not found
    > 210 |   await expect(preview.getByText('follow-me')).toBeVisible({ timeout: 2_000 });
(body-view.tsx restored from a copy after each red run; grep -c 'sandbox=""' → 3, grep -c '<base target="_blank">' → 1)

$ npm run typecheck   → exit 0
$ npm run lint        → exit 0
$ npx playwright test e2e/bodies.spec.ts
  16 passed (23.5s)
```

PASS — `text/html` runs Code and Preview, green 6 times; red run 1 fails at the plain-click page count as planned; red
run 2 fails at the visible-preview check. A4, A7 (403) and A8 hold (blocked entry above).

**Drift:** decision — the plan's red run 2 expected failure at `frame.url()`; in the red run `frame.url()` still read
`about:srcdoc` after the frame was navigated to an error page, so that assertion does not detect it. The scenario
also asserts the preview still shows the body's link text after each click, which is what a user sees, and red run 2
fails there. The `frame.url()` assertions stay.

Phases 3 and 4 are both done; per the plan they land together.

## Phase 5 — A paged HTML body previews what is loaded, with a note

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Risk:** a user opening an HTML response over 1 MiB (read a page at a time) chooses Preview and sees nothing, or a
preview that looks complete but is not; or returns to Code and finds it blank or missing pages read meanwhile
(`monaco.ts` creates the editor once per host). Paging, the frame and the editor's host are observable only in a
browser.

**Changed**
- `src/renderer/response/body-view.tsx` — `BodyText` passes `preview` to `PagedBodyText`. `PagedBodyText`: view starts
  at `defaultView(kind)`; `setView` skips the model rebuild when switching to or from Preview (the model stays as
  is; pages read meanwhile are appended to it as before). While Preview is shown: the editor host keeps rendering
  with `hidden`; a `PreviewFrame` shows `pages.current.join('')`, memoized on `previewShown` and `loadedChars` (so
  each page read renders it again); a note `{testId}-preview-partial` reads "Preview of the first {loaded} of {size};
  Load more to render more" while `remaining > 0`. The existing "Showing … · Load more" line is unchanged.
- `e2e/bodies.spec.ts:655-723` — `sendPagedHtml` sends a ~2.5 MiB `text/html` body of 16-byte lines (first line
  `<p>FIRST-MRK</p>`, line n `<p>F{n:07}</p>`, last `<p>FINAL-MRK</p>`) so each 1 MiB page ends at a line end, and opens
  it in the call panel. Scenario 1: Preview shows FIRST-MRK and the partial note, not FINAL-MRK; Load more until done;
  the note is gone and the frame holds FINAL-MRK. Scenario 2: `data-loaded-chars` is 1 MiB; Preview; one Load more
  (2 MiB); Code: no frame, first line `<p>FIRST-MRK</p>`, last line `<p>F0131071</p>` (the last line of page 2, read
  while Preview was shown).

**Verification**

```
# Red, before implementation (scenarios written first):
$ npm run test:e2e -- e2e/bodies.spec.ts -g "paged HTML"
  ✘  1 … a paged HTML response previews the pages loaded, says so, and renders the rest as Load more reads it (1.0m)
  ✘  2 … Code after Preview on a paged HTML response shows the text, with the pages read while Preview was shown (1.0m)
    Error: locator.click: … (no Preview button: paged bodies had no switch)

# Planned red run — editor host removed in Preview instead of hidden:
  (a) host not rendered at all:
  ✘  … Code after Preview on a paged HTML response … (6.0s)
    Expected: "2097152"   Error: element(s) not found
    > 712 |   await expect(code).toHaveAttribute('data-loaded-chars', String(2 * MIB));
  (b) host replaced by a hidden <span> keeping data-testid and data-loaded-chars, so the run reaches Code:
  ✘  … Code after Preview on a paged HTML response … (6.5s)
    Expected: "<p>FIRST-MRK</p>"
    Received: undefined
    > 719 |     .toBe('<p>FIRST-MRK</p>');       # Code is blank on return, as the plan predicts
(body-view.tsx restored from a copy; grep -c "hidden={previewShown}" → 1)

# Green:
$ npm run typecheck → exit 0
$ npm run lint      → exit 0
$ npm run test:unit →  Tests  592 passed (592)
$ npm run test:e2e -- e2e/bodies.spec.ts
  ✓  17 e2e/bodies.spec.ts:675:5 › a paged HTML response previews the pages loaded, says so, and renders the rest as Load more reads it (5.9s)
  ✓  18 e2e/bodies.spec.ts:703:5 › Code after Preview on a paged HTML response shows the text, with the pages read while Preview was shown (1.9s)
  18 passed (31.3s)
$ for i in 1..4: npx playwright test e2e/bodies.spec.ts
  18 passed ×4 (31.1s–31.9s)
$ npx playwright test e2e/body-safety.spec.ts
  4 passed (3.9s)
$ npm run test:e2e                     # whole suite, after Phases 3–5
  234 passed (5.0m)
```

PASS — both scenarios seen red before the code and green 5 times; the planned red run shows Code blank when the host
is removed; the paged Code scenarios already in `bodies.spec.ts` (JSON paging, 17 MiB, large typed body) pass.

**Drift:** decision — the plan keeps "the current rebuild path" for Code; `setView` skips the rebuild when switching
to or from Preview, because the model is already current (pages are appended while hidden) and an HTML body has no
formatter, so a rebuild of up to every loaded page would only repeat the same text. Scenario 2's last-line check
shows the model is current without the rebuild.

## Review fixes — `review.md` F1–F4 (fix now)

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

**Changed**
- F1 — `e2e/bodies.spec.ts`: new helper `sendAndSeeRowFor(path)` clicks Send and waits for the one History row whose
  text holds a path unique to the run (`history().filter({ hasText: path })`), returning it. The five new scenario
  entry points use it instead of `sendAndSeeNewRow` (`count + 1`) and `history().first()`: the Phase 2 highlighting
  scenario, `sendHtml`, the request-as-sent scenario, and `sendPagedHtml`. Older scenarios keep `sendAndSeeNewRow`
  (not changed by this change).
- F2 — `context/foundation/test-strategy.md:66`: T2.9's coverage cell names the Code and Preview switch scenario and
  its red run; the 2026-12-18 `revised:` line names T2.9.
- F4 — `context/changes/html-response-preview/spike-inert-frame.md`: a "Not tried" section (the app's own server,
  Playwright request observation, other browsers, modifier-clicks, `target="_self"` in the app, unusual bodies),
  dated, with the results above it unchanged.
- F3 — no code change; three red runs below.

**Verification**

```
# F1
$ npm run test:e2e -- e2e/bodies.spec.ts
  18 passed (31.7s)
$ for i in 1..3: npx playwright test e2e/bodies.spec.ts
  18 passed (30.5s) / 18 passed (30.0s) / 18 passed (29.1s)

# F3 red A — KIND_LABEL html: 'HTML' → 'Text' (completion-view.tsx)
mutated count: 1
$ npm run test:e2e -- e2e/bodies.spec.ts -g "its Body tab reads HTML"      (vite build ran: ✓ built in 682ms)
  ✘  1 e2e/bodies.spec.ts:523:5 › an HTML response shows highlighted in the editor, its Body tab reads HTML, and it has no Pretty / Raw switch
    Error: expect(locator).toBeVisible() failed                              # the "Body HTML" tab
restored count: 1

# F3 red B — BodyViewLabel draws Pretty / Raw for html (`const buttons = SWITCHES.prettyRaw;`)
mutated count: 1
$ npm run test:e2e -- e2e/bodies.spec.ts -g "its Body tab reads HTML"      (✓ built in 509ms)
  ✘  1 e2e/bodies.spec.ts:523:5 › … and it has no Pretty / Raw switch
    Error: expect(locator).toHaveCount(expected) failed   Expected: 0   Received: 1
restored count: 1

# F3 red C — request-as-sent.tsx passes `preview` to BodyText
first attempt: the replacement matched nothing (mutated count: 0); the run passed and is not a result
second attempt (line-anchored sed):
mutated count: 1
$ npm run test:e2e -- e2e/bodies.spec.ts -g "Request as sent"             (✓ built in 497ms)
  ✘  1 e2e/bodies.spec.ts:609:5 › a request sent with Content-Type text/html shows no Code / Preview switch in Request as sent
    Error: expect(locator).toHaveCount(expected) failed   Expected: 0   Received: 1
restored count: 0  (git diff --stat -- request-as-sent.tsx: no change)

# After the restores (rebuilt):
$ npm run typecheck → exit 0
$ npm run lint      → exit 0
$ npm run test:unit →  Tests  592 passed (592)
$ npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts      (✓ built in 493ms)
  22 passed (34.4s)
```

PASS — F1: new scenarios read History by their run's URL, 4 clean runs of `bodies.spec.ts`. F3: each of the three
assertions fails with the behaviour it protects removed; each mutation counted before the run, each run rebuilt the
app, and a final rebuild ran after the last restore. F2 and F4 are documentation.

**Drift:** none — the fixes are those `review.md` lists as fix now; no plan path outside the phases was touched
beyond the review's named files.

## Review fixes, round 2 — `/code-review` findings 1–3

- **Executor:** lz-build (finding 1's function test-first)
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

Author's instruction (2026-12-18): "fix 1 and 3, update note for 2".

**Findings and outcome**
1. *Preview renders a doctype page in quirks mode; a leading BOM folds `<head>` into the body* (important). Quirks
   part **disputed by observation**: with `<base target="_blank">` in front of `<!DOCTYPE html>`, the frame reports
   `document.compatMode === 'CSS1Compat'`, because a srcdoc document is never set to quirks mode (HTML, "iframe srcdoc
   document"). BOM part **confirmed and fixed**: the page's `<title>` was not in `<head>`. A first implementation moved
   `<base>` after leading whitespace, comments and a doctype; it was replaced by the BOM strip alone once the e2e run
   showed the doctype move changes nothing.
2. *Each Load more re-renders a paged preview from the top* (nit). Accepted; the partial note now says so.
3. *Inline Preview → Code loses the editor's scroll position* (nit). Fixed: `MonacoBody` stays mounted with `hidden`
   while Preview is shown, as the paged view already did.

**Changed**
- `src/renderer/response/preview-document.ts` (new) — `previewDocument(text)`: drops a leading U+FEFF and returns
  `<base target="_blank">` + the body. Comment cites the srcdoc no-quirks rule and the BOM reason.
- `src/renderer/response/preview-document.test.ts` (new) — base first (doctype included); a leading BOM dropped; a
  BOM later in the body kept.
- `src/renderer/response/body-view.tsx` — `PreviewFrame` uses `previewDocument`; `InlineBodyText` always renders
  `MonacoBody`, `hidden` in Preview, with the frame beside it; `MonacoBody` takes `hidden`; the partial note reads
  "Preview of the first {loaded} of {size}. Load more renders the preview again with more of the page, from the top."
- `e2e/bodies.spec.ts` — `sendHtml` takes an optional page; two scenarios "Preview of a page with a doctype / a byte
  order mark and a doctype renders in standards mode, with its head in the head" (`compatMode` and the head's
  `<title>`); scenario "Code after Preview keeps the place a reader scrolled to in an HTML response"; the Phase 3
  scenario's `response-body` in Preview is now `toBeHidden()` instead of `toHaveCount(0)` (the editor is kept
  mounted).

**Verification**

```
# Unit, red then green (a stub returning today's `<base target="_blank">${text}`):
$ npx vitest run --project unit src/renderer/response/preview-document.test.ts
     × a leading byte order mark is dropped, so it does not open the body before the head
      Tests  1 failed | 2 passed (3)
$ (after the BOM strip)
      Tests  3 passed (3)

# E2e, red against the build before body-view.tsx changed:
$ npm run test:e2e -- e2e/bodies.spec.ts -g "standards mode|keeps the place"      (✓ built in 713ms)
  ✓  1 … Preview of a page with a doctype renders in standards mode, with its head in the head
  ✘  2 … Preview of a page with a byte order mark and a doctype renders in standards mode, with its head in the head
    -   "title": "Std",
    +   "title": null,
  ✘  3 … Code after Preview keeps the place a reader scrolled to in an HTML response
    Expected: "<p>line 2</p>"
    Received: "<p>line 0</p>"
# Scenario 1 passed before the change: it is the observation that disputes the quirks claim, kept as a guard that
# the <base> prefix never costs standards mode. No code mechanism exists to remove for a red run.

# Green:
$ npm run typecheck → no errors     $ npm run lint → exit 0
$ npm run test:unit →  Tests  595 passed (595)
$ npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts
  25 passed (34.1s)
$ for i in 1..3: npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts
  25 passed (27.3s) / 25 passed (23.2s) / 25 passed (22.5s)
$ npm run test:e2e
  237 passed (3.5m)
```

PASS — the BOM and scroll fixes were each seen red before the change and green after, 4 clean runs, full suite green.

**Drift:** decision — finding 1's suggested fix (insert `<base>` after the doctype) was not kept: the e2e observation
shows a srcdoc document stays in standards mode with the prefix first. Only the leading BOM is handled. The inline
editor now stays mounted in Preview (finding 3), changing one Phase 3 assertion from "removed" to "hidden".

## Review fixes, round 3 — second `/code-review` findings 1, 2 and 4

- **Executor:** lz-build (the two pure functions test-first)
- **Status:** done
- **Started:** 2026-12-18
- **Finished:** 2026-12-18

Author's choice (2026-12-18): fix #1 with a 16 MiB cap, #2, and #4. Not fixed: #3 (app-server GETs and `_self`
navigation, accepted in ADR 0005 and plan revision 3) and #5 (non-UTF-8 bodies read as UTF-8, as Code already does;
decoding is outside this change).

**Findings and outcome**
1. *A very large paged body in Preview throws during render past V8's string limit, and BodyBoundary takes Code with
   it* (important). Fixed: Preview joins at most `PREVIEW_MAX_CHARS` (16 MiB of characters); a note
   `{testId}-preview-capped` says "Preview shows the first 16.0 MiB of the page; Code shows the rest."; a failure of
   the join is caught in the component and shown as `{testId}-error` beside Code, not thrown.
2. *`previewDocument(text)` rebuilt on every 2 s poll render* (nit). Fixed: `useMemo` keyed on `text` in
   `PreviewFrame`.
4. *Under `npm run dev` (no CSP) Preview loads remote images and styles* (nit). Fixed: the srcdoc starts with
   `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`.
   It adds restrictions only. In production it also blocks what the page's CSP admitted: a body's relative `<img>`
   and stylesheet no longer reach the app's server.

**Changed**
- `src/renderer/response/preview-document.ts` — `PREVIEW_POLICY`; `previewDocument` prefixes the policy `<meta>`
  before `<base target="_blank">`; `PREVIEW_MAX_CHARS` and `previewPages(pages, limit)` returning `{ text, capped }`.
- `src/renderer/response/preview-document.test.ts` — policy prefix and its exact value; BOM cases kept; three
  `previewPages` cases (within, past, exactly at the limit).
- `src/renderer/response/body-view.tsx` — `PreviewFrame` memoizes the srcdoc (variable `srcdoc`); `PagedBodyText`
  uses `previewPages` inside a `try` in its memo, renders the capped note or the partial note, and an error paragraph
  on failure.
- `e2e/body-safety.spec.ts` — Preview's `/x` check now expects the block by the frame's policy (a message at
  `about:srcdoc` naming `'${origin}/x'` and `img-src data:`) and no console error at any app-origin URL; the final
  console filter no longer excludes `${origin}/x`.
- `e2e/bodies.spec.ts` — the standards-mode scenarios also check a `<style>` rule applies (`rgb(0, 128, 0)`); new
  scenario "Preview of a paged HTML response larger than 16 MiB renders its first 16 MiB and says Code shows the
  rest" (17.5 MiB body read in Code, then Preview once).
- `context/foundation/test-strategy.md` — T1.8 cell: the relative image is blocked by the frame's own policy; the
  remaining unobserved case is a `target="_self"` navigation; `revised:` line amended.
- ADR 0005 is **not edited** (accepted ADRs are immutable). Its decision — a sandboxed srcdoc frame under the
  unchanged production CSP, with the `<base>` prefix — still holds; the frame's own policy only adds restrictions.
  Its consequence "a relative URL sends a GET to the app's server" is now true for `target="_self"` navigation only.

**Verification**

```
# Unit red (stub with today's behaviour), then green:
$ npx vitest run --project unit src/renderer/response/preview-document.test.ts
      Tests  6 failed | 1 passed (7)
      Tests  7 passed (7)

$ npm run test:e2e -- e2e/bodies.spec.ts e2e/body-safety.spec.ts
  26 passed (40.9s)

# Red R1 — policy <meta> removed from previewDocument
first attempt: the mutation applied (Python asserted one match) but the shell expanded `${body}` in the grep, so the
recorded count read 0; redone with grep -F and single quotes:
mutated count: 1   policy meta count: 0
$ npm run test:e2e -- e2e/body-safety.spec.ts -g "text/html"      (✓ built in 493ms)
  ✘  1 e2e/body-safety.spec.ts:116:7 › a text/html body holding markup shows as text, runs nothing and opens nothing
    Error: expect(received).toBe(expected)   Expected: true   Received: false     # no block of /x by img-src data:
restored meta count: 1

# Red R2 — `style-src 'unsafe-inline'` removed from PREVIEW_POLICY
mutated count: 1
$ npm run test:e2e -- e2e/bodies.spec.ts -g "standards mode"      (✓ built in 496ms)
  ✘  … a doctype renders in standards mode, with its head in the head
  ✘  … a byte order mark and a doctype renders in standards mode, with its head in the head
    -   "color": "rgb(0, 128, 0)",
    +   "color": "rgb(0, 0, 0)",
restored count: 1

# Red R3 — PREVIEW_MAX_CHARS 64 MiB
mutated count: 1
$ npm run test:e2e -- e2e/bodies.spec.ts -g "larger than 16 MiB"  (✓ built in 494ms)
  ✘  1 e2e/bodies.spec.ts:798:5 › Preview of a paged HTML response larger than 16 MiB renders its first 16 MiB and says Code shows the rest
    Expected substring: "first 16.0 MiB"   Error: element(s) not found
restored count: 1

# After the restores (rebuilt):
$ npm run typecheck → exit 0     $ npm run lint → exit 0
$ npm run test:unit →  Tests  599 passed (599)
$ npm run test:e2e
  238 passed (3.8m)
$ for i in 1..3: npx playwright test e2e/bodies.spec.ts e2e/body-safety.spec.ts
  26 passed (37.4s) / 26 passed (36.2s) / 26 passed (38.5s)
```

#2 (memoization) has no behavioural test: it changes how often a string is built, not what is shown.

PASS — each fixed behaviour seen red with its mechanism removed, full suite green, 4 clean runs of the two specs.

**Drift:** decision — the plan's Preview is "under the unchanged production CSP" with only the `<base>` prefix; the
frame now carries its own stricter policy as well (author's choice). The production CSP is unchanged and nothing is
relaxed. Phase 4's A7 observation (the `/x` request refused by the server) no longer applies: the request is not
made. Phase 5's paged preview is capped at 16 MiB (author's choice), where the plan joined every loaded page (A6).
