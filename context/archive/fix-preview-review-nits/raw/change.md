---
change_id: fix-preview-review-nits
title: Fix the open review items of the HTML preview, from error ids to link navigation
status: closed
ticket: null
created: 2026-12-18
updated: 2026-12-18
closed: 2026-12-18
produced-by: lz-change
---

## Intent

fix-preview-review-nits

Items chosen (author's answer, 2026-12-18): "Duplicate error test id, Cap note unit, Charset decoding, _self link
navigation"

## Boundary

**This change covers:**
- Duplicate error test id: a failed preview join and a failed page read both render `{testId}-error` in
  `PagedBodyText` (`src/renderer/response/body-view.tsx`); the preview failure gets its own id.
- Cap note unit: the 16 MiB preview cap counts characters (`PREVIEW_MAX_CHARS`,
  `src/renderer/response/preview-document.ts`), but the capped note formats it with `sizeText` as bytes ("16.0 MiB").
- Charset decoding: an HTML response body is decoded by its declared charset instead of always as UTF-8
  (`textDecoder` in `body-view.tsx`). Code view shares the decoding, so it changes too.
- `_self` link navigation: a body link with `target="_self"` (or a relative URL) can navigate the preview frame, to an
  app page in production and to any page under `npm run dev`. This change stops it. Refined 2026-12-18 (see Notes):
  the preview is restored after the navigation; the request itself is not prevented.

**Explicitly not in this change:**
- Decoding JSON, XML, plain-text or request bodies by charset — the chosen item names HTML bodies.
- Any change to the production CSP — `AGENTS.md` non-negotiable.
- Preview for other content types, Preview on the request body as sent, remembering the view choice — out of scope
  in `html-response-preview` and not requested here.

## Notes

- Follow-up to `html-response-preview` (`context/archive/html-response-preview/record.md`, section 5; PR #38). The
  first two items are the round-3 `/code-review` nits; the last two were accepted findings of that change.
- The last two items reopen earlier decisions, so planning has to address them, not only implement them:
  - `_self` navigation: link rewriting before `srcdoc` was rejected in `html-response-preview/plan.md` (Alternatives:
    "needs the same parse step as sanitising"), and ADR 0005 records the navigation as an accepted consequence. A fix
    that changes ADR 0005's consequences or mechanism needs a superseding ADR, not an edit.
  - Charset decoding: the shared UTF-8 decoder also feeds Code view and paged reads (streaming `TextDecoder`, one per
    file). The paged path decodes page by page, so a charset taken from a `<meta>` in the body is not known before the
    first page.
- The first two items are small; the last two are not. A plan may split them into phases that can ship separately.
- 2026-12-18, author's decisions during planning (`plan.md`):
  - `_self` navigation: restore, not prevent. When the frame loads anything it did not start, it is re-mounted with
    the same `srcdoc` (`spike-self-navigation.md`, G2). The navigation's request still goes out: to an app page in
    production, to any URL under `npm run dev`, and the other page shows briefly. Preventing it would mean rewriting
    the body's links, which `html-response-preview` rejected.
  - Charset: byte order mark, then the Content-Type `charset`, then a `<meta>` within the first 1024 bytes, then
    UTF-8; an unknown label falls back to UTF-8 with a note.
- 2026-12-18, closed: shipped in PR #39 (merge `fed22ed`). All 3 phases done with verification; review verdict
  merge-with-fixes, F1 fixed, F2 accepted; two code-review rounds, findings fixed or accepted. Status corrected from
  `planned` (artifacts showed `reviewing`).
