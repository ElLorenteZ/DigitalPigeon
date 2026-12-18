---
produced-by: lz-spike
assumption: "A: an <iframe sandbox=\"\"> holding the body through srcdoc, inside a page served with the production CSP header, runs none of the T1.8 markup, loads no remote resource, opens no page and causes no navigation on a link click, and Playwright can observe all of it. B: registering Monaco's Monarch HTML grammar and showing a body with <script> and <style> causes no console error, CSP violation or failed load."
verdict: "A: fails as stated (inert holds; no-navigation and observability do not). B: holds."
timebox: 60m / about 10m by the clock (22:27 to 22:30 for the runs), plus the write-up
versions: "@playwright/test 1.64.1 (its bundled headless Chromium), monaco-editor 0.57.0, vite 8.3.5, Node 22.22.2; CSP read from src/server/http.ts at e05f96a"
updated: 2026-12-17
---

# Spike: inert HTML preview frame and Monaco HTML grammar

## Assumption

**A.** An `<iframe sandbox="">` (no `allow-*` tokens) whose `srcdoc` is the response body, inside a page served with
the production CSP header, (1) runs no script from the body, (2) loads no remote resource, (3) opens no page and
navigates nothing when a link in it is clicked or a form submitted, and (4) Playwright can observe each of these.

**B.** Registering `monaco-editor/languages/definitions/html/register.js` (0.57.0) and opening a body holding
`<script>` and `<style>` under the production CSP causes no console error, no CSP violation and no failed request.

## Prediction (written before running)

A (author): "Holds, fully observable — sandboxed srcdoc frame under the production CSP runs nothing, the remote image is
blocked, link clicks do nothing, and Playwright sees the frame state and violations. Confidence medium."

B (assistant; the author gave none): "Holds — Monarch HTML grammar loads lazily, `<script>`/`<style>` content tokenises
as plain text, no console error, no CSP violation, no failed request. Confidence medium."

## What happened

A: one Node script started a page server sending the CSP string read from `src/server/http.ts` and a second server on
another port standing for a remote host. The page's own script (from `'self'`) created `<iframe sandbox="">` and set
`srcdoc` to a body holding the T1.8 markup plus `<base href>`, a remote stylesheet, `@import`, a CSS `url()`, a remote
`<img>`, a `data:` image, a meta refresh, plain, `_blank`, `_top`, relative and `_self` links, a form, a nested iframe
and an `<object>`. Every script in the body sent a beacon to the page server, so any execution showed as a server hit.
Each case ran in a fresh Playwright context: load, click one element in the frame, then read server hits, frame URLs,
page count, top URL, console, and `securitypolicyviolation` events in both documents. Three setups were run: the bare
frame, the frame with `<base target="_blank">` prepended to the body, and the bare frame under the CSP plus
`frame-src 'none'`.

B: a minimal Vite bundle importing `editor.api.js`, the editor worker, and the XML and HTML Monarch registrations,
served with the production CSP; one editor showing an HTML body with `<style>`, `<script>` (holding `<`), an `onerror`
attribute and an entity.

## Verdict: A fails as stated; B holds

**A, by part:**

| Part | Result |
|---|---|
| 1. No script runs | **Holds.** No beacon reached the server in any case. `<script>`, `onerror`, `onload` blocked by the sandbox; the `javascript:` link blocked by the inherited `script-src 'self'`; meta refresh refused by the sandbox. |
| 2. No remote load | **Holds for remote origins.** The srcdoc document inherits the page's CSP: remote image, CSS `url()`, stylesheet, `@import`, `<base href>`, `<object>` and the nested remote iframe were all blocked. **But** a relative `<img src="x">` resolved against the app page's URL and was fetched from the app's own server (`GET /x`), admitted by `img-src 'self'`. |
| 3. No page, no navigation | **Holds for new pages, fails for the frame itself.** `_blank` (sandbox, no `allow-popups`), `_top` (sandbox, no top navigation) and form submission (no `allow-forms`) were blocked. A plain remote link navigated the frame; `default-src 'self'` blocked it, and the preview was replaced by `chrome-error://chromewebdata/`. A relative link (`href="relative"`) navigated the frame to the app's own origin (`GET /relative` on the page server), allowed by `default-src 'self'`; the sandbox stays on that frame, so nothing ran. |
| 4. Observable from Playwright | **Partly.** `frame.evaluate` and `frameLocator(...).click()` work inside the sandboxed frame. The init script ran in the frame, but its `securitypolicyviolation` listener received nothing: violations inside the frame reach only the console. The top document's recorder saw a violation only when the frame tried to navigate somewhere `frame-src` refused. |

**Setups tried for part 3:**
- `<base target="_blank">` prepended: plain and relative links became blocked popups; the preview stayed. A body's own
  `target="_self"` link still navigated the frame to the app origin. A second `<base target="_self">` later in the body
  did not override the first.
- `frame-src 'none'` added to the CSP: `srcdoc` still rendered (about:srcdoc is not checked against `frame-src`); the
  relative link was blocked too, but the preview was still replaced by an error page and the violation reached the top
  document's recorder. This setup changes the production CSP.

**B:** languages registered were `plaintext`, `xml`, `html`. The HTML chunk loaded lazily from `'self'`; requests were
the page, the main script, the CSS, `html-*.js` and the editor worker, all 200. No console message, no page error, no
failed request, no CSP violation, `__pwned` unset. Tags, attribute names and values, and delimiters got `*.html`
tokens; `<style>` and `<script>` content (including `a < b`) was one untyped token, drawn as plain text. Vite built no
JavaScript or CSS language chunk.

## Surprises

1. **A sandboxed frame is noisy.** Every blocked script, image and stylesheet logs a console **error**: 17 to 19 per
   hostile body. `e2e/body-safety.spec.ts:123` asserts the console holds no error. A rendered view of the T1.8 body
   fails that assertion while being inert; the assertion and the console listener (`e2e/body-safety.spec.ts`
   `beforeAll`) would need to tell the frame's errors from the app's.
2. **The violation recorder is blind inside the frame** (prediction said "fully observable"). The CSP events are not
   delivered to a listener in a document whose scripts the sandbox disables. Observation inside the frame is through
   the console, server hits and `frame.url()`.
3. **The body can replace the preview.** A link with a relative URL or an explicit `target="_self"` navigates the frame
   to a page on the app's own origin; a remote link replaces it with a browser error page. Nothing runs either way, but
   the preview no longer shows the body. `<base target="_blank">` stops links without their own target only.
4. **The body can make GET requests to the local server.** Relative image URLs (and a same-origin frame navigation)
   reach the app's server. The server answers non-API GETs with static files only and the operations are `POST /api/*`
   with token and Origin checks (`AGENTS.md`, ADR 0003), so no operation runs; whether the request carries the session
   cookie was not checked.
5. **`srcdoc` works under `frame-src 'none'`.** A stricter CSP would not stop the frame from rendering.
6. B: no surprise. The prediction matched every observation, so B was near the line of not needing a spike; it was
   cheap and closed the "unregistered embedded language" question from `research.md`.

## Not tried

Added 2026-12-18 after `review.md` F4 (lesson "List what a spike did not try"); the results above are unchanged.

- **This app's server and page.** A ran against a standalone Node page server sending the CSP string, not the app's
  server: no session cookie, no token exchange, no React page. The app-side behaviour was checked later in Phase 4
  (`progress.md`): `GET /x` is answered 403 there.
- **Request observation from Playwright.** The spike observed the frame's requests as hits on its own servers, never
  through Playwright's `request` events. In Phase 4 those events and the page's CDP `Network` domain reported none of
  the frame's requests (the frame runs out of process).
- **Browsers other than Playwright 1.64.1's bundled headless Chromium.** The e2e suite runs the installed Google
  Chrome; Phases 3–5 ran there. Firefox, Safari and other Chromium versions were not run.
- **Modifier-clicks.** Only plain clicks were made in the frame. Cmd+click and Shift+click open a tab; found in the
  second plan review and checked in Phase 4 (`opener === null`).
- **A body's `target="_self"` link inside the app.** The navigation it causes was seen on the spike page only.
- **Bodies with a `<meta charset>` other than UTF-8, `<frameset>`, `<embed>`, or `<base href>` placed before the
  prefixed `<base target>`.** Not run.

## What this means for the plan

- **Frame-based render, viable on safety:** with `sandbox=""` (no tokens) and the inherited CSP, no script from the body
  ran and no remote origin was reached in any case tried. It does contradict the literal `AGENTS.md:15` wording, which
  names `<iframe srcdoc>`; the plan has to argue that, and the rule text likely needs an amendment naming the sandboxed
  form, which is an `AGENTS.md`/ADR edit inside this change's "rule stands" boundary only if the author accepts it.
- **Frame-based render, needs work on preview stability:** links that navigate the frame replace the preview. Options
  for the plan to weigh: accept it with a "reload preview" control, prepend `<base target="_blank">` (covers links
  without a target), or rewrite links before setting `srcdoc` (needs a parse step, which `research.md` notes was
  rejected before for `DOMParser`).
- **Tests:** a rendered-view row in T1.8 cannot reuse "no console error" as written, and must observe the frame by
  server hits, `frame.url()` and the console filtered to the frame, not by `window.__pwned` or the top-page recorder.
  The 2026-11-23 lesson (an unasserted CSP expectation) applies directly.
- **Sanitise-to-elements** (the fallback named at the start of the spike) is not needed for safety, but stays the
  only approach that removes surprises 1, 3 and 4 at the source.
- **Code view:** register `monaco-editor/languages/definitions/html/register.js` in `src/renderer/monaco.ts` beside the
  XML one; no worker, no CSP change.

## Code

Deleted. It lived in the session scratchpad (`spike/spike.mjs`, `spike/b/`), never in the repository. Fragments worth
keeping:

```js
// Page script (served from 'self'): the frame under test.
const f = document.createElement('iframe');
f.setAttribute('sandbox', '');   // no allow-* tokens
f.srcdoc = '<base target="_blank">' + body;
```

```js
// Playwright: what works inside a sandboxed srcdoc frame.
const frame = page.frames().find((fr) => fr !== page.mainFrame());
await frame.evaluate(() => document.body.innerText);   // works
await page.frameLocator('#preview').locator('#plain').click();
frame.url();   // 'about:srcdoc' before; the navigated URL or 'chrome-error://chromewebdata/' after
```

```js
// Monaco: the one import the code view needs (lazy chunk, no worker).
import 'monaco-editor/languages/definitions/html/register.js';
```
