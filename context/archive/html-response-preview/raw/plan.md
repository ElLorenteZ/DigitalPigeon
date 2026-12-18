---
change_id: html-response-preview
status: draft
produced-by: lz-plan
created: 2026-12-17
updated: 2026-12-18
inputs: [change.md, research.md, spike-inert-frame.md]
revised: 2026-12-18 — revision 1 (first lz-plan-review, REVISE), revision 2 (second lz-plan-review, REVISE: modifier-click opens a tab), revision 3 (Phase 4 defect drift: the preview frame's requests are not observable); see the Revision sections at the end
---

# Plan: Toggle an HTML response body between code and an inert rendered preview

## Approach

An HTML response body gets a **Code | Preview** switch in the place the Pretty / Raw switch is drawn today
(`src/renderer/response/body-view.tsx:170-212`). **Code** is the default for every body and shows the recorded text in
the existing read-only Monaco editor, highlighted by Monaco's Monarch HTML grammar (registered beside XML in
`src/renderer/monaco.ts:12`; no worker, no CSP change — spike B). **Preview** replaces the editor with an
`<iframe sandbox="">` (no `allow-*` token) whose `srcdoc` is `<base target="_blank">` followed by the decoded body.

The property that makes this the right approach here: the **browser** enforces inertness, not code in this repository.
The sandbox disables every script, popup, form and top-level navigation, and the srcdoc document inherits the
production CSP, which blocks every remote load (spike A, parts 1–2). Nothing parses the untrusted markup in the
renderer, which keeps the reason `DOMParser` was rejected in `editor-and-formatting` intact, and no dependency is added.
The cost is that the literal rule at `AGENTS.md:15` names `<iframe srcdoc>` as forbidden; the author chose (2026-12-17)
to amend the wording so it permits exactly this form while the principle — a body never runs as live HTML in the app —
stays. Because ADRs are immutable, the amendment is a new ADR that refines the clause in ADR 0002 and ADR 0003, not an
edit to them.

Preview is offered on the **response** body only (change.md boundary); `request-as-sent.tsx:30` keeps Code alone. A
body read in pages (over 1 MiB) previews the pages loaded so far, with a note that the preview is partial, and Load more
re-renders it (author's answer, 2026-12-17). Leaving Preview and returning re-mounts the frame, which also restores a
preview that a body's own `target="_self"` link navigated away (spike A, surprise 3).

A plain click on a link in Preview opens nothing (the sandbox blocks the popup that `<base target="_blank">` asks
for). A Cmd+click or Shift+click opens the link in a new browser tab: the sandbox does not block a new tab the user
asks for (checked in the second plan review, @playwright/test 1.64.1). The author accepts this as the user's own act
(2026-12-17, recorded in `change.md` Notes); ADR 0005 records it as a consequence.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Sanitise to an allowlist of elements in the app's own DOM (`DOMParser` or a new DOMPurify dependency) | Parses untrusted markup in the renderer — the reason `DOMParser` was rejected in `context/archive/editor-and-formatting/record.md:51-52`. Safety then rests on the allowlist being complete instead of on the browser sandbox. Adds a dependency or a hand-written walker to maintain. Author chose the frame (2026-12-17). |
| Frame plus `frame-src 'none'` added to the CSP | Spike A: srcdoc still renders, but a navigating link still replaces the preview with an error page, and the CSP is "fixed" by `AGENTS.md:15-16`; a CSP edit buys nothing the `<base target>` prefix does not. |
| Rewrite links in the body before setting `srcdoc` (strip `href`, `target`) | Needs the same parse step as sanitising. Spike A shows the only remaining navigation (explicit `_self`) runs no script and reaches only the app's static files; re-mount on switch restores the preview. |
| Preview first (rendered by default) | Author chose Code first: nothing renders until asked. |
| Preview only for bodies stored whole, or disabled until every page loads | Author chose a partial preview with a note. |
| Third view beside Pretty / Raw for every kind | HTML has no formatter (`src/core/body-format.ts:40-44`); Pretty would equal Raw. A two-view Code / Preview switch for `html` only keeps JSON and XML unchanged. |

## Out of scope

- Rendering any other type (SVG, Markdown, XML, images, PDF) — change.md boundary.
- A Preview switch on the request body as sent (`request-as-sent.tsx:30`) — the boundary covers the response; the
  request body does get HTML highlighting in Code as a side effect of the new `html` kind.
- A "reload preview" control, link rewriting, or any other handling of a body's own `target="_self"` navigation beyond
  re-mount on switch — not requested; spike A shows nothing runs.
- Remembering Code / Preview across bodies or launches — change.md boundary; matches Pretty / Raw today
  (`body-view.tsx:123-125`).
- Any CSP change, including `frame-src` — `AGENTS.md:15-16`.
- A Pretty (formatted) HTML view — no HTML formatter exists and none is requested.
- Reading the Pencil design for the switch's look — blocked by the pen.dev limit during research; the switch reuses the
  Pretty / Raw buttons' markup and place (see For the reviewer).

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | A sandboxed srcdoc frame under the production CSP runs no body script and reaches no remote origin. | The approach is unsafe; Phase 2 stops. | yes — **verified**, spike A parts 1–2 (`spike-inert-frame.md`) |
| A2 | Monaco's Monarch HTML grammar loads under the production CSP with no worker, error or violation. | Phase 1 needs a different highlighting route. | yes — **verified**, spike B |
| A3 | `<base target="_blank">` prepended keeps links without their own target from navigating the frame (blocked popup instead). | Plain links replace the preview; re-mount still restores it. | no — verified, spike A attempt 2a |
| A4 | The body-safety scenario can tell the frame's console errors ("Blocked script execution in 'about:srcdoc'…", "violates … Content Security Policy") from the app's own, by Playwright's `ConsoleMessage.location().url` being `about:srcdoc` or, failing that, by message text. | Phase 3 needs a narrower console check: an allowlist of the exact blocked-load messages the hostile body produces. | no — **verified** in Phase 4's run (`progress.md`): every frame message has `location().url === 'about:srcdoc'` |
| A5 | `frameLocator` and `frame.url()` reach a sandboxed frame inside the real app as they did in the spike page. | Phase 2 and 3 assertions need another observation route (capture-server hits only). | no — verified on the spike page, not in the app |
| A6 | Joining the loaded pages of a paged body into one `srcdoc` string is acceptable for the sizes a user loads by hand. | A very large loaded body (hundreds of MiB) is slow or hits V8's string limit (`body-view.tsx:244-245`). | no — Risks |
| A7 | A relative URL in a previewed body (the T1.8 body's `<img src="x">`) produces one request to the app's own server, `GET /x`, refused with 403 (no session cookie: `SameSite=Strict`, `src/server/http.ts:176,181-183`, from a frame with an opaque origin) or 404 (cookie sent, no such file), and Chromium logs one "Failed to load resource" console error whose location is that URL, not `about:srcdoc`. | Phase 4's expected-error assertion names the wrong status or count. | no — **verified** in Phase 4's run: 403, one error located at `http://127.0.0.1:<port>/x`. Revision 3: Playwright cannot record the request itself (the frame is out of process), so the console error is the observation |

| A8 | A tab opened by a modifier-click from the preview has no handle on the app tab (`window.opener` is `null`) and runs nothing on the app's origin with the app's state. | A body link could reach the app tab through `opener`; Phase 4's check fails and the modifier-click decision needs revisiting (`noopener` cannot be forced on a body's links without parsing). | no — a cross-origin opener exposes almost nothing, and a same-origin link opens the app's own static files; **verified** in Phase 4's run: `window.opener === null` in the Cmd+click tab |

No load-bearing assumption is unverified; no spike is needed before approval.

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 1 | The rule text permits exactly the sandboxed form | `context/foundation/decisions/0005-*.md`, `AGENTS.md` | lz-build (record via `/lz-adr`) | `npm run lint`; grep |
| 2 | An HTML response shows highlighted in Code, labelled HTML | `src/core/body-format.ts`, `src/core/body-format.test.ts`, `src/renderer/monaco.ts`, `src/renderer/response/body-view.tsx`, `src/renderer/response/completion-view.tsx`, `e2e/bodies.spec.ts` | lz-tdd (kind) then lz-build | `npm run typecheck`; `npm run test:unit`; `npm run test:e2e -- e2e/bodies.spec.ts` |
| 3 | A response body under 1 MiB toggles Code ↔ Preview | `body-view.tsx`, `completion-view.tsx`, `src/index.css`, `e2e/support.ts`, `e2e/bodies.spec.ts` | lz-e2e | `npm run test:e2e -- e2e/bodies.spec.ts` |
| 4 | Preview of the T1.8 body is inert, and the test shows it | `e2e/body-safety.spec.ts`, `e2e/support.ts`, `context/foundation/test-strategy.md` | lz-e2e | `npm run test:e2e -- e2e/body-safety.spec.ts`, plus two red runs |
| 5 | A paged HTML body previews what is loaded, with a note | `body-view.tsx`, `e2e/bodies.spec.ts` | lz-e2e | `npm run test:e2e -- e2e/bodies.spec.ts` |

**Phases 3 and 4 land together.** Phase 3 alone ships Preview with `body-safety.spec.ts` still exercising `text/html`
once, in the default Code view, so Preview would have no T1.8 coverage. Phase 3 is verified on its own, but it is not
committed to `main` (or merged) without Phase 4.

Test-layer routing follows `context/foundation/test-strategy.md:50` (T1.8: e2e against the built UI, because only the
production CSP shows whether script runs) and T2.9 (the switch keeps the body in view, e2e).

### Phase 1 — the rule text permits exactly the sandboxed form

**Changes:**
- New ADR `0005` via `/lz-adr`: a response body may be shown rendered only inside `<iframe sandbox="">` with no
  `allow-*` token, fed by `srcdoc`, under the unchanged production CSP; every other live-HTML route stays forbidden.
  Refines the "never rendered as live HTML" clause of ADR 0002 (`…0002…md:47-48`) and ADR 0003 (`…0003…md:66-67`)
  without superseding either ADR's main decision. Cites `spike-inert-frame.md` as the evidence and records surprises
  1, 3 and 4 and the modifier-click new tab (Revision 2) as accepted consequences.
- `AGENTS.md:15-16`: the forbidden list keeps `dangerouslySetInnerHTML`, `innerHTML`, `webview` and adds "an
  `<iframe>` without `sandbox=\"\"`, or one with any `allow-*` token"; names ADR 0005 as the one permitted form.
- `context/foundation/tech-stack.md:58`: the control "Never render response HTML as live DOM" gains the ADR 0005
  exception.

**Verification:**

```
$ npm run lint
expected: exit 0 (oxfmt checks AGENTS.md; context/** is excluded)
$ grep -n "sandbox" AGENTS.md context/foundation/decisions/0005-*.md context/foundation/tech-stack.md
expected: the permitted form named in all three
```

**Done when:** ADR 0005 is accepted by the author, and AGENTS.md no longer forbids what Phase 3 builds while still
forbidding every other route.

**Executor:** lz-build — documentation; the decision content comes from `/lz-adr`.

### Phase 2 — an HTML response shows highlighted in Code

**Changes:**
- `src/core/body-format.ts:6`: `BodyKind` gains `'html'`; `bodyKind` (`:21-38`) returns it for a declared
  `text/html` only. `+xml` types, XHTML included, stay `xml` (`:31-33`).
- `createFormatter` (`:40-44`): `html` gets the pass-through formatter.
- `src/core/body-format.test.ts:58`: the `text/html` → `'raw'` case becomes `'html'` (red first).
- `src/renderer/monaco.ts:12`: import `monaco-editor/languages/definitions/html/register.js`.
- `body-view.tsx:153`: `languageOf('html')` is `'html'` (falls out of the existing mapping).
- `body-view.tsx:183`: `BodyViewLabel` returns `null` for `html` as well as `raw` in this phase, so no Pretty / Raw
  switch appears on HTML before Phase 3.
- `src/renderer/response/completion-view.tsx:12`: `KIND_LABEL` is keyed by every `BodyKind` and gives the Body tab its
  type label (`:161`); it gains `html: 'HTML'`. Without the entry `npm run typecheck` fails.

**Verification:**

```
$ npm run typecheck
expected: exit 0
$ npm run test:unit
expected: body-format.test.ts passes with text/html → 'html'
$ npm run test:e2e -- e2e/bodies.spec.ts
expected: new scenario — a text/html response "<p class=\"a\">hi</p>" shows in Code with more than one token span on
          its line (.view-line span span count > 1); red run with the html register import removed shows one span
$ npm run test:e2e -- e2e/body-safety.spec.ts
expected: unchanged and green (text/html still has no switch)
```

**Done when:** an HTML response body is highlighted and its Body tab reads "HTML"; JSON, XML and plain bodies are
unchanged; body-safety passes.

**Executor:** lz-tdd for the `bodyKind` change (pure function, test exists); lz-build for the Monaco import, whose
only check is the e2e token-span observation.

### Phase 3 — a response body under 1 MiB toggles Code ↔ Preview

**Changes:**
- `body-view.tsx`: `View` gains `'code' | 'preview'` for `html` (or a separate union; executor's choice). `BodyText`
  takes a `preview` prop; `completion-view.tsx:112` and `:200` pass it, `request-as-sent.tsx:30` does not.
- `BodyViewLabel`: for `html` with `preview`, buttons **Code** and **Preview**, `aria-pressed`, same markup, portal and
  `sr-only` sentence pattern as Pretty / Raw (`:184-211`). Code is the default for each body (`:123-125` pattern).
- `InlineBodyText`: in Preview, render `<iframe sandbox="" srcdoc={'<base target="_blank">' + text}
  data-testid="{testId}-preview" title="Rendered preview of the response body">` in place of `MonacoBody`; the frame
  is unmounted when Code is chosen, so returning to Preview re-mounts it.
- `src/index.css`: the frame takes the `.body-editor` box (`:145-147`, `:1070-1074`) — 20rem, border, radius — and a
  white background. A srcdoc document with no background of its own is transparent, so the app's `--bg` (`#0d0f12`)
  would show behind default black text; white is what a browser shows for such a page.
- `e2e/support.ts:72-81`: `showBodyView` accepts `'Code' | 'Preview'`.

**Verification:**

```
$ npm run test:e2e -- e2e/bodies.spec.ts
expected: new scenarios —
  1. text/html response opens in Code (Monaco lines hold "<h1>"); Preview shows a frame whose body text is the
     heading's text (frameLocator); Code again shows the Monaco lines.
  2. the switch keeps the body area in view after each click (T2.9 pattern, toBeInViewport).
  3. a request sent with Content-Type text/html, opened in Request as sent, shows no Code / Preview switch.
  4. a sandbox check: the frame's `sandbox` attribute is present and empty.
  5. the frame element's computed background colour is rgb(255, 255, 255).
```

**Done when:** all five scenarios pass; a fresh response opens in Code. Not committed without Phase 4.

**Executor:** lz-e2e — the switch, the frame and the viewport are only observable in a browser.

### Phase 4 — Preview of the T1.8 body is inert, and the test shows it

**Changes:**
- `e2e/body-safety.spec.ts:36-45`: the `text/html` row is exercised in Code and Preview. In Preview the existing text
  assertions (`:106-117`, Monaco `.view-line`) are replaced by frame observations, because the top-window flag and the
  CSP recorder cannot see inside the frame (research Surprise 4, spike A part 4):
  - script: `frame.evaluate(() => window.__pwned)` is `null` — the hostile markup sets the flag on its own window,
    which `frame.evaluate` reads inside the sandboxed frame (spike A, part 4), and the top-window `flag()` stays `null`;
  - remote load: the body gains a remote `<img>` and stylesheet pointing at the capture server, and the capture server
    records no request for them;
  - plain click on the body's URL link in the frame: no new page (`app.pages()`), top URL unchanged, `frame.url()`
    still `about:srcdoc`;
  - Cmd+click on the same link (the step `body-safety.spec.ts:108-112` takes in Code): exactly one new page, whose URL
    is the clicked link's URL; the app tab's URL unchanged; `frame.url()` still `about:srcdoc`; both flags `null`.
    For A8, the scenario reads `window.opener === null` in the new page and asserts it; the new page is closed before
    the next view runs, so later page counts start from the app tab alone;
  - the relative URL (A7, revision 3): the console holds exactly one error located at `${origin}/x`, and it reads
    "status of 403" or "status of 404" (any other error stays a failure under the console rule below). This shows the one
    refused request. It does not show that no other request from the frame succeeded: the frame runs out of process
    and Playwright records none of its requests, and a successful load logs nothing. The T1.8 body holds no other
    relative URL, and `frame.url()` staying `about:srcdoc` shows no navigation;
  - console: the frame's blocked-script and CSP messages are excluded by origin (`location().url === 'about:srcdoc'`)
    or, if A4 fails, by an exact allowlist. The one "Failed to load resource" error for `/x` (A7) is excluded by its
    exact URL, `http://127.0.0.1:<port>/x`, and nothing broader. Every other console error still fails the test.
    `expectNoCspViolations` still holds for the top document.
- `context/foundation/test-strategy.md:50`: T1.8's coverage cell names the Preview view and its observations;
  frontmatter `revised:` line (lesson "Update a test-strategy row's coverage cell").

**Verification:**

```
$ npm run test:e2e -- e2e/body-safety.spec.ts
expected: all four types pass; text/html runs Code and Preview
Red run 1 (lesson "Show each test red"): remove `sandbox=""` from the frame
expected: fails at the plain-click no-new-page assertion — with <base target="_blank"> and no sandbox, a plain click
          opens a page
Red run 2: remove the `<base target="_blank">` prefix
expected: fails at frame.url() — the plain link navigates the frame
```

**Done when:** green with both red runs recorded in `progress.md` with their expected/received lines; T1.8 row updated.

**Executor:** lz-e2e — T1.8 is an e2e row; only the built UI carries the CSP.

### Phase 5 — a paged HTML body previews what is loaded, with a note

**Changes:**
- `PagedBodyText` (`body-view.tsx:255-427`): Preview joins `pages.current` into the `srcdoc` (prefix as Phase 3); a
  note `data-testid="{testId}-preview-partial"` ("Preview of the first {loaded} of {size}; Load more to render more")
  shows while `remaining > 0` (`:383`); each completed page re-renders the frame. Code keeps the current rebuild path
  (`:301-333`).
- The editor host `<div ref={host}>` (`:394-399`) **stays mounted** while Preview is shown, hidden (the `hidden`
  attribute or `display: none`), not removed. `useBodyEditor` creates its editor once, on mount, for that host
  (`src/renderer/monaco.ts:59-81`, effect deps `[host]`); a host removed and re-added leaves the editor attached to the
  detached node and Code blank. Pages read while Preview is shown are still appended to the hidden model (`:360-361`),
  so Code is current on return. The inline path has no such constraint: `MonacoBody` is its own component and
  re-creates its editor when re-mounted.

**Verification:**

```
$ npm run test:e2e -- e2e/bodies.spec.ts
expected: new scenario — a text/html response over 1 MiB with a marker near the start and another at the end:
  1. Preview shows the first marker and the partial note; after Load more until done, the note is gone and the frame
     text holds the end marker.
  2. Code after Preview shows Monaco lines holding the first marker, and `data-loaded-chars` equals the count before
     Preview plus every page loaded while Preview was shown. Red run: remove the host from the DOM in Preview
     instead of hiding it; expected: the Code lines are empty.
```

**Done when:** both scenarios pass with the red run recorded; the paged Code view scenarios already in
`bodies.spec.ts` still pass.

**Executor:** lz-e2e — paging and the frame are browser-only.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| A body's `target="_self"` link replaces the preview with an app page or an error page | medium (real pages have links) | low — nothing runs; confusing | Re-mount on switch (Phase 3); accepted consequence in ADR 0005 |
| A relative URL in a body sends GETs to the local server (spike surprise 4) | high for real pages | low — static files only; operations need POST, token and Origin (ADR 0003) | Recorded in ADR 0005; no change. Phase 4 observes only refused ones (revision 3) |
| The frame's console noise hides a real app error in body-safety | medium | medium — T1.8 loses its "no console error" net | Phase 4 excludes by frame origin only, or by exact allowlist; the one app-server error (`/x`, A7) by its exact URL |
| A future edit adds an `allow-*` token "to make the preview look right" | low | high — scripts or popups | AGENTS.md wording (Phase 1); Phase 3 scenario 4 asserts the empty `sandbox` attribute |
| Large partial previews re-render slowly | low | low | Re-render per Load more only; A6 |
| A modifier-click opens a body's link in a new tab | medium (a user's habit) | low — the user's own act; the tab is outside the app (A8) | Author's decision; ADR 0005 consequence; Phase 4 asserts the app tab and the frame stay put and `opener` is `null` |
| The design (Pencil) draws the switch differently | unknown | low — label and place change | Reuses Pretty / Raw markup; re-check when pen.dev access returns |

## For the reviewer

- **Phase 4 observes the frame's requests to the app's server only when refused (revision 3).** The author chose the
  console route over CDP attachment to the frame's process or a request log in the server. A body that loads a real
  static file from the app (200) is not detected by T1.8. Attack whether that matters: such a load runs nothing (CSP,
  sandbox) and reaches only files the UI already serves.
- **Weakest link: Phase 4's console filter (A4).** If Playwright cannot attribute console messages to `about:srcdoc`,
  the fallback allowlist must be exact, or T1.8's console net quietly widens. Attack whether "exclude by origin" can
  hide an app error that happens to be logged while the frame loads.
- **The script check in Phase 4 cannot be shown red by removing the sandbox.** The inherited CSP blocks inline
  script and `javascript:` links on its own (spike A), so with `sandbox` removed the flag still stays `null`. Red run
  1 therefore observes the popup the sandbox prevents, not script. The script assertion's red run would need the CSP
  removed too, which only the dev server does (`npm run dev`, no CSP); attack whether that gap is acceptable or
  whether the plan should name a dev-server red run (lessons 2026-12-04: no sanctioned way to run e2e against dev).
- **change.md agreement.** Resolved in revision 2: `change.md` Notes and its out-of-scope line now record the ADR that
  narrows the wording and the modifier-click exception (author's approval, 2026-12-17).
- **Modifier-click (A8).** A plain click opens nothing; Cmd/Shift+click opens a new tab by the author's decision. The
  `opener` check runs only on the Cmd+click path Phase 4 takes; Shift+click opens a window by the same mechanism and is
  not tested separately.
- **Design unread.** The switch's look follows Pretty / Raw, not the Pencil design.
- **White frame background (Phase 3).** Not asked of the author; added in revision 1 from the plan review, because a
  transparent srcdoc document on the dark theme is unreadable. White matches what a browser shows for a page with no
  background. The author can overrule it at the Phase 3 check.

## References

- `src/renderer/response/body-view.tsx:108,123-125,153,170-212,255-427` — views, default, language, switch, paging
- `src/core/body-format.ts:6,21-44`; `src/core/body-format.test.ts:58` — kinds and the `text/html` → `raw` pin
- `src/renderer/monaco.ts:10-12` — where grammars are registered
- `src/renderer/response/completion-view.tsx:112,200`; `src/renderer/response/request-as-sent.tsx:30` — call sites
- `src/server/http.ts:22-25` — the CSP, unchanged
- `e2e/body-safety.spec.ts:36-45,76-79,104-124`; `e2e/support.ts:72-81,176-184` — T1.8 scenario and helpers
- `context/foundation/test-strategy.md:50` — T1.8 row
- `context/changes/html-response-preview/research.md`, `spike-inert-frame.md` — evidence
- `context/archive/editor-and-formatting/record.md:51-52` — `DOMParser` rejected for parsing untrusted markup

## Revision 1 (2026-12-17, after lz-plan-review: REVISE)

No phase had started (`progress.md` absent); no phase was renumbered or dropped.

| Review finding | Resolution |
|---|---|
| Blocking: the T1.8 body's `<img src="x">` makes the frame request `GET /x` from the app's server; the refusal logs a console error located at that URL, which "exclude by origin" keeps, so Phase 4 fails as written | Assumption A7; Phase 4 asserts exactly that one request by path (403 or 404) and excludes only that one console error by its exact URL |
| `KIND_LABEL` (`completion-view.tsx:12`) is keyed by every `BodyKind`; `'html'` breaks typecheck | Phase 2 touches `completion-view.tsx`, adds `html: 'HTML'`, verifies with `npm run typecheck` |
| A paged body's editor host removed in Preview leaves Code blank on return (`monaco.ts:59-81`) | Phase 5 keeps the host mounted and hidden; scenario 2 with a red run |
| Phase 3 alone ships Preview with no T1.8 coverage | Phases 3 and 4 land together; stated under the phase table and in Phase 3's done-when |
| Transparent frame on the dark theme | Phase 3: white frame background, scenario 5; flagged under For the reviewer |
| `change.md` out-of-scope line contradicts Phase 1 | Not resolvable in the plan (`change.md` belongs to `lz-change`); still listed under For the reviewer, to be closed by an `/lz-change` note before `/lz-build` |

## Revision 2 (2026-12-17, after the second lz-plan-review: REVISE)

No phase had started; no phase was renumbered or dropped.

| Review finding | Resolution |
|---|---|
| Blocking: Cmd+click and Shift+click on a link in the sandboxed preview open a new tab; Phase 4's "Cmd+click … no new page" fails, and `change.md` says "no navigation … out of the view" | Author accepts a modifier-click opening a new tab as the user's own act. Approach states it; A8 added; Phase 4 asserts plain click opens nothing and Cmd+click opens exactly one page with `opener` `null` while the app tab and the frame stay put; red run 1 observes the plain click; Risks row added |
| The "Phases 3 and 4 land together" paragraph split the phase table | Paragraph moved below the table; rows 1–5 contiguous |
| `change.md` still contradicted Phase 1 | Author approved a dated note: `change.md` out-of-scope line refined and Notes record the ADR wording decision and the modifier-click exception |

## Revision 3 (2026-12-18, after a Phase 4 defect drift in `progress.md`)

Phases 1–3 are done and verified (`progress.md`); none was changed, renumbered or dropped. Phase 4 is blocked at one
assertion; Phase 5 has not started.

| Finding | Resolution |
|---|---|
| Defect drift, Phase 4: the scenario was to record requests to the app's server while Preview is shown and assert exactly `GET /x`. Playwright 1.64.1 with Google Chrome runs the sandboxed `srcdoc` frame out of process; `page.on('request')`, `context.on('request')` and the page's CDP `Network` domain record none of its requests. The console shows `GET /x` refused with 403 at `http://127.0.0.1:<port>/x`. | Author chose the console route (2026-12-18). Phase 4 asserts exactly one app-origin console error, at `/x`, with status 403 or 404; the claim narrows from "nothing else from the frame reaches the app's server" to "the one relative URL is refused". The gap is stated in Phase 4 and under For the reviewer. |
| Rejected: attach a CDP session to the frame's process before Preview is chosen | Unproven (would need a spike), and adds CDP wiring to `e2e/support.ts` used nowhere else. |
| Rejected: record non-API GETs in the e2e-launched server | Changes `src/server/`, outside `change.md`'s boundary. |
| A4 and A8 checked in the same run | A4 verified (frame messages at `about:srcdoc`); A8 verified (`window.opener === null` in the Cmd+click tab). A7 status verified (403). |

