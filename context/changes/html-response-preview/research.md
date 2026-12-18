---
change_id: html-response-preview
produced-by: lz-research
questions: 5
updated: 2026-12-17
---

# Research: HTML body as code and as an inert rendered preview

## Questions asked
1. Where is the body view switch drawn, and what decides which content types get one? — **answered**
2. What production CSP applies, where is it set, and what does it allow for frames, images, styles, `blob:` and
   `data:`? — **answered** for the policy text; partially for how it applies to a child frame
3. What sanitiser, HTML parser, Monaco HTML support or recorded decision exists for rendering bodies? — **answered**
4. What does `e2e/body-safety.spec.ts` assert per view, and what would a rendered view have to pass? — **answered**
5. How does the Pencil design draw the toggle, and does it show an HTML preview? — **unanswered**

## Findings

### 1. The view switch and which types get one

**Answer:** The Pretty / Raw switch is `BodyViewLabel`, drawn only for `json` and `xml` kinds. `text/html` maps to
`raw`, so an HTML body today has no switch and is shown as `plaintext` in Monaco, with no highlighting.

**Evidence**
- `src/core/body-format.ts:21-38` — `bodyKind` reads `Content-Type` only (no sniffing); JSON and XML types are named,
  everything else, `text/html` included, returns `'raw'`.
- `src/core/body-format.test.ts:58` — a test pins `text/html` → `'raw'`.
- `src/renderer/response/body-view.tsx:108` — `type View = 'pretty' | 'raw'`; two views only.
- `src/renderer/response/body-view.tsx:170-212` — `BodyViewLabel` returns `null` for `kind === 'raw'` (`:183`); two
  `aria-pressed` buttons; portalled into `controls` when given (`:211`), with the sentence `sr-only` there (`:189`).
- `src/renderer/response/body-view.tsx:153` — `languageOf`: `raw` → `'plaintext'`, otherwise the kind name as the
  Monaco language id.
- `src/renderer/response/body-view.tsx:124-126` and `:270-271` — view defaults to `'pretty'` per body; a choice does not
  carry to the next body.
- `src/renderer/response/body-view.tsx:31-66` — `BodyText` picks `InlineBodyText` (body in its document, decoded whole,
  `:112-151`) or `PagedBodyText` (body in a GridFS file, read a page at a time with Load more, `:255-427`).
- `src/shared/ipc-contract.ts:179-180` — `BODY_PAGE_BYTES` is 1 MiB, equal to the inline limit.
- `BodyText` call sites: `src/renderer/response/completion-view.tsx:112` (stacked layout),
  `src/renderer/response/completion-view.tsx:200` (tabbed layout, switch portalled into `.tab-controls`, `:186-190`),
  `src/renderer/response/request-as-sent.tsx:30` (the request body as sent, no `controls`).

**Verified by:** reading; `git grep` for call sites (text search).

**Confidence:** high.

### 2. The production CSP

**Answer:** One policy string, sent as a response header only with the built UI's static files:
`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self';
object-src 'none'; base-uri 'none'`. There is no `frame-src`, `child-src`, `worker-src`, `form-action`, `sandbox` or
`navigate-to` directive; frames fall back to `default-src 'self'`. `blob:` is admitted nowhere. Dev (`npm run dev`)
sends no CSP.

**Evidence**
- `src/server/http.ts:22-25` — the `CSP` constant; comment says AGENTS.md fixes it.
- `src/server/http.ts:154-157` — header set on static file responses only.
- `src/server/http.ts:41-44` — dev middleware path, no CSP.
- `src/server/http.int.test.ts:31`, `:634-638` — an integration test pins the exact string.
- `AGENTS.md:15-16` — "Never relax the production CSP."
- `context/archive/editor-and-formatting/record.md` ("What was rejected") — `blob:` / `worker-src` in the CSP rejected
  for the same reason.

**Verified by:** reading; the integration test asserts the string.

**Confidence:** high for the policy text. How the policy applies inside a child browsing context (inheritance into an
`about:srcdoc` or sandboxed frame, where violations are reported) is not verified here — see Unanswered.

### 3. Sanitiser, parser, Monaco HTML support, recorded decisions

**Answer:** No sanitiser or HTML parser is a dependency. A prior change rejected `DOMParser` partly because it "parses
untrusted markup in the renderer". The rule against live HTML is stated in AGENTS.md and repeated in ADR 0002, ADR 0003
and `tech-stack.md`, with the threat named: script from a body runs on the app's origin and reaches the whole API.
Monaco ships a Monarch HTML grammar loadable the same way XML is loaded today, needing no worker.

**Evidence**
- `package.json` dependencies — `fast-xml-parser`, `lucide-react`, `monaco-editor`, `mongodb`, `react`, `react-dom`,
  `undici`, `zod`; no sanitiser (no DOMPurify or similar).
- `context/archive/editor-and-formatting/record.md:51-52` — `DOMParser` rejected: rewrites entities, needs the whole
  document, "also parses untrusted markup in the renderer".
- `context/archive/wsdl-import/record.md:39` — `DOMParser` rejected again: not available in Node or unit tests.
- `AGENTS.md:15-16` — forbids `dangerouslySetInnerHTML`, `innerHTML`, `<iframe srcdoc>`, `webview` by name.
- `context/foundation/decisions/0002-the-app-is-a-local-web-app-served-from-127-0-0-1.md:47-48` and
  `context/foundation/decisions/0003-the-app-is-reachable-only-through-127-0-0-1-on-the-host-or-in-a-container.md:66-67`
  — "response bodies remain untrusted input and are never rendered as live HTML".
- `context/foundation/tech-stack.md:58` — threat row: "XSS from a response body reaches the whole API"; control
  includes "Never render response HTML as live DOM".
- `context/foundation/test-strategy.md:50` — T1.8 names "HTML preview" as one vector of the script-execution risk.
- `src/renderer/monaco.ts:10-12` — only JSON (`language/json/monaco.contribution.js`) and the Monarch XML grammar
  (`languages/definitions/xml/register.js`) are registered.
- `node_modules/monaco-editor/esm/vs/languages/definitions/html/register.js` — Monarch HTML registration, id `html`,
  mimetype `text/html`, lazy `import('./html.js')`; same shape as the XML one.
- `node_modules/monaco-editor/esm/vs/languages/definitions/html/html.js:122,137,180,224,239,268` — the grammar hands
  `<script>` and `<style>` content to embedded `text/javascript` and `text/css` languages, which this app does not
  register.
- `node_modules/monaco-editor/esm/vs/language/html/monaco.contribution.js` and `html.worker.js` — the HTML language
  service (completion, formatting) exists separately and needs a worker; `src/renderer/monaco.ts:20-23` creates only
  the editor and JSON workers.

**Verified by:** reading; `find` in `node_modules`.

**Confidence:** high for what exists. Monaco's behaviour for an embedded language that is not registered is not
verified.

### 4. What `body-safety.spec.ts` asserts

**Answer:** For each content type it sends a body of hostile markup, then for each view (Pretty and Raw where
`hasSwitch`, otherwise once) checks that the markup is visible as text in Monaco lines, Cmd+clicks a URL in the body,
and asserts no page flag, no new page, no navigation. After all views: no console or page error, no CSP violation.
`text/html` is listed with `hasSwitch: false`.

**Evidence**
- `e2e/body-safety.spec.ts:27-32` — the markup: `<script>`, `<img onerror>`, `<svg onload>`, `javascript:` link, each
  setting `window.__pwned`.
- `e2e/body-safety.spec.ts:36-45` — the four types; `text/html` has `hasSwitch: false`.
- `e2e/body-safety.spec.ts:104-121` — per view: text visible via `bodyLines` (Monaco `.view-line`), Meta+click on a
  `.view-line`, then `flag()`, page count and URL checks.
- `e2e/body-safety.spec.ts:123-124` — `consoleErrors` empty, `expectNoCspViolations`.
- `e2e/support.ts:176-184` — `recordCspViolations` listens for `securitypolicyviolation` on the top page's `document`
  only.
- `e2e/support.ts:117` — installed with `addInitScript` on the browser context.

**Verified by:** reading.

**Confidence:** high.

## What the code does not say

- The flag `window.__pwned` is read from the top window (`e2e/body-safety.spec.ts:76-79`). Script running in a child
  frame with its own window sets the flag there, not on the top window, so the existing `flag()` check does not observe
  script execution inside a frame.
- `recordCspViolations` attaches to the top `document` (`e2e/support.ts:179`). Whether Playwright's `addInitScript`
  also runs in child frames, and whether a violation inside a frame dispatches to the parent document, is not stated
  anywhere in the repository. The 2026-11-23 lesson on unasserted CSP expectations (`context/foundation/lessons.md:364-374`)
  is the same class of gap: a check that observes less than its claim.
- `bodyKind` is used for both formatting and the switch. Giving `text/html` a switch through `bodyKind` also changes
  `createFormatter` (`src/core/body-format.ts:40-44`) and the language picked by `languageOf`, unless the two are
  separated.
- The view type is a two-value union shared by both body components; a third view (rendered) touches both
  `InlineBodyText` and `PagedBodyText` and the `rebuild` path that rebuilds the Monaco model on switch
  (`src/renderer/response/body-view.tsx:301-333`).

## Surprises

1. **"As code" does not exist today.** HTML is shown as `plaintext` with no switch (`src/core/body-format.ts:21-38`,
   `src/renderer/response/body-view.tsx:153,183`). The code view needs the Monarch HTML grammar registered; the intent
   assumed it was already there.
2. **The toggle would also appear on the request body.** `BodyText` is shared with `request-as-sent.tsx:30`; a request
   sent with `Content-Type: text/html` would get the same switch unless scoped to responses.
3. **Bodies over 1 MiB arrive in pages.** A rendered view of a `PagedBodyText` body sees a truncated document until
   every page is loaded (`src/renderer/response/body-view.tsx:255-427`). The change's boundary does not say what the
   rendered view does then.
4. **The safety test cannot see inside a frame.** Both the script flag and the CSP recorder watch the top window only
   (`e2e/body-safety.spec.ts:76-79`, `e2e/support.ts:176-184`). Any frame-based rendering passes the current test
   whether or not it is inert.
5. **The rule is in three ADR-level places, not only AGENTS.md.** ADR 0002, ADR 0003 and `tech-stack.md:58` restate it,
   and T1.8 names "HTML preview" as a vector. "Inert, rule stands" has to be argued against all of them, and
   `AGENTS.md:15` names `<iframe srcdoc>` as forbidden outright.

## Prior art found

- `context/archive/editor-and-formatting/record.md` — Monaco chosen for bodies; `DOMParser` rejected (entities,
  whole-document, untrusted markup in the renderer); `blob:` and `worker-src` CSP changes rejected. Still holds.
- `context/archive/body-code-editor/` — moved Monaco setup to `src/renderer/monaco.ts`; the place a new grammar is
  registered.
- `context/archive/wsdl-import/record.md:39` — `DOMParser` unavailable in Node and unit tests; relevant if a parse step
  must be unit-tested.
- No archive record or ADR covers rendering a body in any form.

## Unanswered

- **Q5, the design.** The Pencil design (`~/Documents/digital-pigeon.pen`) was not read: the pen.dev plan's usage limit
  blocked the design tools during this research. Whether the design draws an HTML preview, and where its toggle sits
  relative to Pretty / Raw, is open. Settles with one read of the response body screens once the limit resets.
- **CSP inside a child frame.** Whether an `about:srcdoc` or sandboxed frame inherits the header CSP, whether
  `img-src 'self' data:` then blocks remote images there, and where violations are reported. Only a browser answers
  this: an `lz-spike` against the built app (`npm run test:e2e` or `npm start`, not `npm run dev`).
- **Monaco with unregistered embedded languages.** Whether the HTML grammar tokenises `<script>` / `<style>` content
  as plain text or throws or tries to load something when `text/javascript` / `text/css` are absent. Settles by
  registering the grammar and opening an HTML body with both elements, under the production CSP.
- **What "inert" admits.** Whether inline `style` attributes and `<style>` blocks, `data:` images and visible link
  targets are kept or stripped is a product decision for the plan, not a code fact.
