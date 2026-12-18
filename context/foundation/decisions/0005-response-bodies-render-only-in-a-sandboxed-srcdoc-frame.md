---
adr: 0005
title: Response bodies render only in a sandboxed srcdoc frame
status: accepted
date: 2026-12-17
deciders: author
supersedes: null
superseded-by: null
source: changes/html-response-preview/plan.md; changes/html-response-preview/spike-inert-frame.md; conversation (2026-12-17)
produced-by: lz-adr
---

# 0005. Response bodies render only in a sandboxed srcdoc frame

## Context

ADR 0003 (carrying the clause from ADR 0002) states that "response bodies remain untrusted input that is never rendered
as live HTML", and `AGENTS.md` lists `<iframe srcdoc>` among the forbidden techniques. The threat named in
`tech-stack.md` is script from a body running on the app's origin and reaching the whole API.

The change `html-response-preview` asks for an HTML response to be shown rendered as well as as code. The spike
`changes/html-response-preview/spike-inert-frame.md` (@playwright/test 1.64.1, Chromium, the production CSP from
`src/server/http.ts`) showed that an `<iframe sandbox="">` with no `allow-*` token, whose `srcdoc` is the body, inside a
page served with the production CSP:

- runs no script from the body (`<script>`, event attributes, `javascript:` links, meta refresh);
- loads nothing from a remote origin, because the `about:srcdoc` document inherits the page's CSP;
- opens no popup, submits no form and cannot navigate the top window.

The literal wording forbids this form although it meets the principle. This ADR narrows the wording; it does not
replace ADR 0003, whose main decision is unchanged.

## Decision

A response body may be shown rendered in exactly one form: an `<iframe>` with `sandbox=""` and no `allow-*` token,
whose content is set through `srcdoc`, inside the built UI under the unchanged production CSP. The body is prefixed
with `<base target="_blank">` so a plain link click becomes a blocked popup instead of navigating the frame. Every
other route to live HTML stays forbidden: `dangerouslySetInnerHTML`, `innerHTML`, `webview`, a frame without the
empty `sandbox` attribute, a frame with any `allow-*` token, and any CSP change made to support rendering. Code view
(text in the editor) stays the default. This refines the "never rendered as live HTML" clause of ADR 0002 and ADR 0003.

## Alternatives

| Option | Why it lost |
|---|---|
| Keep the rule as worded; show HTML as text only | Does not meet the request for a rendered view. |
| Sanitise the body to an allowlist of elements in the app's own DOM (`DOMParser` or a DOMPurify dependency) | Parses untrusted markup in the UI, the reason `DOMParser` was rejected in `archive/editor-and-formatting/record.md`. Safety would rest on an allowlist being complete instead of on the browser sandbox, and adds a dependency or a hand-written walker. |
| Sandboxed frame plus `frame-src 'none'` in the CSP | Changes the production CSP. The spike showed `srcdoc` still renders under it and a navigating link still replaces the preview with an error page, so it buys nothing the `<base target>` prefix does not. |
| Rewrite links in the body before setting `srcdoc` | Needs the same parse step as sanitising. |

## Consequences

**Gained:** an HTML response can be seen rendered, with the browser's sandbox and the existing CSP enforcing inertness
instead of code in this repository. No dependency is added and the CSP is unchanged.

**Given up:**
- Every blocked script, image and stylesheet in a rendered body logs a console error (17 to 19 for the T1.8 body).
  Tests that assert "no console error" must exclude the frame's messages by origin or by an exact allowlist.
- CSP violations inside the frame reach only the console, not a `securitypolicyviolation` listener. Tests observe the
  frame through `frame.evaluate`, `frame.url()`, server hits and the console.
- A body link with an explicit `target="_self"` or a relative URL can navigate the frame, replacing the preview with an
  app static page or a browser error page. Nothing runs; leaving the preview and returning restores it.
- A relative URL in a body (for example `<img src="x">`) sends a GET to the app's own server. That server answers
  non-API GETs with static files only; operations are `POST /api/*` with token and Origin checks (ADR 0003).
- A Cmd+click or Shift+click on a link in the preview opens it in a new browser tab. The author accepts this as the
  user's own act (2026-12-17). A plain click opens nothing, and the app tab and the preview do not navigate.

**Watch for:** any `allow-*` token added to the frame, a second rendering route, a CSP change made for rendering, or a
browser release in which a sandboxed `srcdoc` frame stops inheriting the parent's CSP. Each reopens the threat this
ADR and ADR 0003 close; `e2e/body-safety.spec.ts` (T1.8) exercises the rendered view to detect the last one.
