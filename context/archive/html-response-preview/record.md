---
change_id: html-response-preview
title: Toggle an HTML response body between source code and an inert rendered preview
produced-by: lz-archive
archived: 2026-12-18
change-opened: 2026-12-17
ticket: null
verdict: merge-with-fixes (lz-review; F1–F4 fixed); /code-review three rounds, rounds 1–2 fixed, round 3 nits left open
outcome: shipped
milestone: none (author request)
branch: html-response-preview (PR #38, commit ca592ed, merge 22e2864)
raw: raw/
---

# Toggle an HTML response body between source code and an inert rendered preview

## 1. What was built

A `text/html` response gets a **Code | Preview** switch where JSON and XML have Pretty / Raw. Code is the default per
body: Monaco with the Monarch HTML grammar (new `'html'` body kind, Body tab label "HTML"). Preview replaces the
editor with `<iframe sandbox="">` (no `allow-*` token) whose `srcdoc` is `previewDocument(text)`
(`src/renderer/response/preview-document.ts`): the frame's own CSP `<meta>` (`default-src 'none'; img-src data:;
style-src 'unsafe-inline'`), then `<base target="_blank">`, then the body with a leading BOM dropped. The editor stays
mounted and hidden during Preview. A paged body (over 1 MiB) previews the pages loaded, re-rendered from the top on
each Load more, capped at 16 Mi characters. The request body as sent has no Preview. ADR 0005 narrows the
`AGENTS.md` rule "never render bodies as live HTML" to exactly this frame. T1.8 (`body-safety.spec.ts`) exercises
Preview inside the frame.

**Differs from the plan:**
- The frame's own CSP `<meta>`, the BOM strip, the 16 MiB cap and the hidden inline editor were added after
  `/code-review`. The plan had only the `<base>` prefix under the inherited production CSP, joined every loaded page,
  and unmounted the inline editor.
- T1.8 cannot record the frame's requests; it observes the frame through console messages, `frame.evaluate`, pages
  opened and what the preview shows (plan revision 3).
- Preview ↔ Code skips the model rebuild for paged bodies. The T2.9 scenario scrolls the body into view before
  switching.

## 2. Why this approach

The browser enforces inertness, not code in this repository: the sandbox blocks script, popups, forms and top
navigation, and CSP (inherited plus the frame's own) blocks every remote load. Nothing parses the untrusted markup in
the UI, and no dependency is added. The cost is a documented exception to the untrusted-body rule (ADR 0005). The
author chose Code first, so nothing renders until asked.

## 3. What was rejected

- **Sanitise into the app's DOM (DOMParser or DOMPurify)** — parses untrusted markup in the UI, the reason DOMParser
  was rejected in `editor-and-formatting`. Safety would rest on an allowlist being complete instead of the sandbox.
- **`frame-src 'none'` in the production CSP** — changes the CSP. `srcdoc` still renders under it, and a navigating
  link still replaced the preview (spike).
- **Rewriting or stripping links before `srcdoc`** — needs the same parse step. Proposed again by code review round 3
  for `target="_self"`; not done.
- **Preview first, or Preview disabled until a paged body is fully loaded** — author chose Code first and a partial
  preview with a note.
- **Observing the frame's requests through CDP attachment or a server-side request log** — unproven, or outside the
  boundary (`src/server/`); the console route was chosen (plan revision 3).
- **Moving `<base>` after the doctype to keep standards mode** (code review round 1) — unnecessary: a `srcdoc`
  document is never in quirks mode. Only the BOM part of that finding was real.
- **Out of scope:** Preview for SVG, Markdown, XML and other types; Preview on the request as sent; remembering the
  view choice; decoding by the declared charset.

## 4. Surprises

- **The sandboxed `srcdoc` frame runs out of process in Chrome.** `page.on('request')`, `context.on('request')` and
  the page's CDP Network domain report none of its requests; the frame has its own CDP session.
- **`frame.url()` stays `about:srcdoc` after the frame is navigated to an error page.** Only a visible-content
  assertion caught the navigation.
- **Cmd/Shift+click on a link in the sandboxed frame opens a new tab**, despite no `allow-popups`. Accepted as the
  user's own act; the tab's `window.opener` is `null`.
- **The frame's CSP violations reach only the console**, not a `securitypolicyviolation` listener, and every blocked
  load logs an error (attributed to `about:srcdoc`).
- **A body's relative `<img src="x">` reached the app's server** (`GET /x`, 403) under the production CSP's
  `img-src 'self'`, until the frame's own policy blocked it.
- **A leading BOM opens `<body>` before the page's `<head>`**, putting its `<title>` in the body.
- **A T2.9 viewport scenario failed 2 in 21 runs:** where the result lands after Send varies by about 46 px.

## 5. What still stands

- **The whole safety boundary is `previewDocument` plus `sandbox=""`** (`preview-document.ts`, `body-view.tsx`
  `PreviewFrame`). An `allow-*` token, a dropped `<meta>`, or a second rendering route reopens T1.8. `bodies.spec.ts`
  asserts the empty sandbox attribute; `body-safety.spec.ts` the policy block of `/x`.
- **Not observed by any test:** a body's `target="_self"` link navigating the frame to an app page. Under
  `npm run dev` (no page CSP) such a link can load a remote page in the frame. Accepted (ADR 0005 consequence).
- **Bodies are decoded as UTF-8 whatever the charset**, in Preview as in Code. Accepted (outside this change).
- **Open nits from code review round 3:** a failed preview join and a failed page read both render
  `{testId}-error`, and the capped note formats a character count with `sizeText` ("16.0 MiB").
- **ADR 0005 is accepted, not edited** since the frame's own policy was added. Its consequence "a relative URL sends
  a GET to the app's server" now holds only for `target="_self"` navigation.
- **If Preview breaks:** check `previewDocument`'s prefix first, then whether Chrome still inherits the parent CSP
  into `srcdoc` (ADR 0005, Watch for).
