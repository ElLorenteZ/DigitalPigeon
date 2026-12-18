---
change_id: html-response-preview
title: Toggle an HTML response body between source code and an inert rendered preview
status: closed
ticket: null
created: 2026-12-17
updated: 2026-12-18
closed: 2026-12-18
produced-by: lz-change
---

## Intent

I want to have possibility to preview html response as a code and as rendered html - with toggle switch option

## Boundary

**This change covers:**
- A toggle on the response body view for HTML responses, switching between the source (code) view and a rendered view.
- The rendered view is inert: no script execution, no remote loads (images, styles, fonts, frames), no navigation or
  form submission out of the view. The AGENTS.md rule "Response bodies are untrusted input. Never render them as live
  HTML" stands unchanged, and the production CSP is not relaxed.
- Extending `e2e/body-safety.spec.ts` so `text/html` is exercised in both views (it currently expects no view switch for
  `text/html`) and still records no `__pwned` flag and no CSP violation.

**Explicitly not in this change:**
- Relaxing the untrusted-body rule or the CSP through an ADR — considered and rejected; the rendered view must satisfy
  the existing rule. Refined 2026-12-17 (see Notes): an ADR that narrows the rule's *wording* to permit exactly a
  sandboxed `srcdoc` frame, keeping the principle and the CSP unchanged, is in scope.
- Rendering non-HTML types (SVG, Markdown, XML, images, PDF) — not requested; a separate change if wanted.
- Running page scripts or loading remote assets for a "faithful" render — excluded by the safety rule.
- A persisted preference for the default view across responses or launches — not requested.

## Notes

- The mechanism that makes a render inert (sanitising to an allowlist, a sandboxed frame without `allow-scripts`, or
  another approach) is open. AGENTS.md lists `<iframe srcdoc>` among the forbidden techniques, so any frame-based
  approach must be argued against that wording in the plan; a spike may be needed to prove inertness under the built
  app's CSP.
- Related constraint sources: `AGENTS.md` (untrusted-body rule, CSP notes), `e2e/body-safety.spec.ts` (T1.8),
  `context/foundation/test-strategy.md`.
- 2026-12-17, author's decisions during planning (`plan.md`):
  - Mechanism: `<iframe sandbox="">` with no `allow-*` token, fed by `srcdoc`, under the unchanged production CSP
    (`spike-inert-frame.md`). The `AGENTS.md` wording that names `<iframe srcdoc>` as forbidden is narrowed by a new
    ADR to permit exactly this form; the principle "never render a body as live HTML" and the CSP stay.
  - "No navigation … out of the view" excludes one case: a link the user deliberately Cmd+clicks or Shift+clicks in
    the preview may open in a new browser tab, as the user's own act. A plain click opens nothing, and the app tab and
    the preview never navigate.
- 2026-12-18, closed: merged as PR #38 (`ca592ed`, merge `22e2864`). An HTML response has Code | Preview; Preview is
  `<iframe sandbox="">` + `srcdoc` with the frame's own CSP `<meta>` and `<base target="_blank">`, paged bodies capped
  at 16 MiB (ADR 0005). All 5 phases verified; review F1–F4 fixed, F5–F6 accepted; two code-review rounds fixed; round 3
  nits (duplicate `response-body-error` test id, the cap note showing characters as "MiB") and non-UTF-8 decoding left
  open, listed in the PR.
