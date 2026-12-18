---
produced-by: lz-spike
assumption: "A: in Google Chrome, with today's preview prefix (frame CSP meta + <base target=\"_blank\">) in an <iframe sandbox=\"\"> srcdoc frame, body links with target=\"_self\" and target=\"\" navigate the frame and target=\"_parent\" does not; of three non-parsing guards, a CSS pointer-events rule in the prefix stops mouse clicks but not Enter and can be undone by the body, CSP navigate-to is ignored, and re-setting srcdoc when the frame's load event fires a second time restores the preview after every navigation. B: Chrome's TextDecoder accepts the same labels as Node 22.22.2 and decodes a split multi-byte character in stream mode."
verdict: "A: holds, with one prediction wrong (target=\"\" does not navigate) and one limit (the load-event guard restores the preview but does not stop the request). B: holds."
timebox: 45m / about 10m (15:19–15:20 for the runs, plus building and the write-up)
versions: "Google Chrome 159.0.8154.110 driven by @playwright/test 1.64.1 (channel 'chrome'), Node 22.22.2; production CSP read from src/server/http.ts at f7aacb3; prefix and PREVIEW_POLICY from src/renderer/response/preview-document.ts at f7aacb3"
updated: 2026-12-18
---

# Spike: what navigates the preview frame, and what stops it

## Assumption

**A.** In Google Chrome, with today's preview prefix (`<meta http-equiv="Content-Security-Policy"
content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">` then `<base target="_blank">`) in an
`<iframe sandbox="">` `srcdoc` frame:
1. links with `target="_self"` and `target=""` navigate the frame; `target="_parent"` does not;
2. a prefix rule `a, area { pointer-events: none !important }` stops a mouse click on a `_self` link, not Enter on the
   focused link, and a body rule `a { pointer-events: auto !important }` undoes it;
3. `navigate-to 'none'` in the frame's CSP is ignored;
4. re-setting `srcdoc` when the frame's `load` event fires a second time restores the preview after a `_self`
   navigation, same-origin or remote.

**B.** Chrome's `TextDecoder` accepts `windows-1252`, `iso-8859-1`, `shift_jis`, `euc-kr`, `gbk`, `utf-16le`, throws
`RangeError` for an unknown label, and decodes Shift_JIS `82 A0` split across two `stream: true` calls as `あ`.

## Prediction (written before running)

A (author, 45 min): "_self and \"\" navigate the frame; _parent is blocked. CSS pointer-events stops mouse clicks but
not Enter on a focused link, and the body's own CSS can undo it. navigate-to is ignored. Re-loading on a second load
event restores the preview every time. Confidence medium."

B (assistant): holds as in Node.

## What happened

One Node script started a page server (production CSP header on, or off to stand for `npm run dev`) and a second
server for a remote origin. The page's own script created the frame with the prefix and a body of five links (`_self`,
`""`, `_parent`, a named target, no target) to `/nav` on either server, and optionally the load-event reset. Each case
ran in a fresh Playwright context: wait for the body, click (or focus and press Enter), wait 700 ms, then read the
frame URL, its text, new pages, the top URL, load and reset counts, server hits and console lines. B ran
`TextDecoder` in the page through `page.evaluate`.

## Verdict: A holds with one wrong prediction and one limit; B holds

**A, production CSP:**

| Case | Frame after | Request | Notes |
|---|---|---|---|
| `target="_self"`, same origin | app page (`/nav`) | `GET /nav` to app | navigates |
| `target="_self"`, remote | `chrome-error://chromewebdata/` | none | page CSP refuses; error page replaces the preview |
| `target=""` | body unchanged | none | **follows the `<base target="_blank">`**: blocked popup |
| `target="_parent"` | body unchanged | none | "Unsafe attempt to initiate navigation" (sandbox) |
| named target, frame has no name | body unchanged | none | blocked popup |
| named target, frame `name` matches | app page | `GET /nav` | navigates (the app's frame has no `name`) |
| no target | body unchanged | none | blocked popup |
| G1 CSS, click | body unchanged | none | click never lands (Playwright timeout) |
| G1 CSS, Enter on focused link | app page | `GET /nav` | navigates |
| G1 CSS, body overrides | app page | `GET /nav` | navigates |
| G2 load reset, click same-origin | body restored | `GET /nav` to app | loads=3, resets=1 |
| G2 load reset, click remote | body restored | none (CSP) | restored from the error page |
| G2 load reset, Enter | body restored | `GET /nav` | |
| G3 `navigate-to 'none'` | app page | `GET /nav` | "Unrecognized Content-Security-Policy directive 'navigate-to'" |

**A, no page CSP (`npm run dev`):** the same, except `_self` to the remote origin loads the remote page in the frame
(`remote /nav` hit). G2 restores the body afterwards, but the remote server has already received the request.

**B:** Chrome matches Node: the six labels construct (`iso-8859-1` → `windows-1252`), `bogus` throws `RangeError`,
`0xE9` → `é`, split Shift_JIS → `あ`.

## Surprises

1. **`target=""` does not navigate the frame** (predicted it would). An empty `target` attribute falls back to the
   document's base target, here `_blank`, so it is a blocked popup. The only self-targets that navigate are
   `target="_self"` and a target naming the frame, and the app's frame has no `name`.
2. **The load-event reset restores the preview; it does not stop the navigation.** The request is sent first
   (`GET /nav` reached the app; under no page CSP the remote server received it), the page loads, then the reset
   replaces it. The user sees the other page briefly. It ran once per navigation with no loop (`resets=1`, `loads=3`).
3. **Under the production CSP a remote `_self` link sends no request**: the page CSP refuses the navigation before it
   leaves. Only same-origin `_self` navigation reaches a server in production.

## What this means for the plan

- **The `_self` item reduces to one attribute value**, `target="_self"` (and a target equal to the frame's name, which
  stays absent). `target=""`, `_parent`, named targets and links without a target already do nothing.
- **Load-event reset (G2) is viable and needs no parsing:** it restores the preview after any self-navigation,
  same-origin, remote or error page, by mouse or keyboard. It does not prevent the request or a brief flash of the
  other page. The spike wrote the attribute directly (`frame.srcdoc = frame.srcdoc`). React is expected to skip a
  same-value `srcDoc` update, so the app would need a re-mount (a key bump) or a direct write; not tried. The plan has
  to state this as "restores", not "prevents".
- **CSS pointer-events (G1) is not a guard:** keyboard activation and the body's own CSS bypass it. It would also stop
  Cmd+click tabs, which the author accepted as wanted.
- **`navigate-to` is not available** in Chrome 159.
- **Preventing the request itself** remains possible only by changing the body's `target="_self"` before `srcdoc`.
  That is the parse step `html-response-preview` rejected; a plan that wants prevention has to revisit that decision.
- **Charset (B):** the decoder labels behave in Chrome as in Node; unknown labels throw, so a plan must handle
  `RangeError`.

## Not tried

- Other browsers; Chrome versions other than 159.
- `<area>` links, `<form>` with `target="_self"` (forms are blocked by the sandbox anyway), `<meta http-equiv=refresh>`
  (blocked by the sandbox in the earlier spike).
- Inside the real app: React re-mount as the reset mechanism, the paged view, the Code ↔ Preview switch during a
  reset, and Playwright observation of the flash.
- Repeated navigations in quick succession, and a navigation started while a reset is loading.
- A body that sets a different `<base target>` before the prefix: impossible, since the prefix comes first.
- B: decoding whole bodies in the app; BOM handling under non-UTF-8 labels; `<meta charset>` inside srcdoc.

## Code

Deleted. It lived in the session scratchpad (`spike2/spike.mjs`), never in the repository. Fragment worth keeping:

```js
// Page script (served from 'self'): restore the preview when the frame loads anything after its own srcdoc.
let expectOwn = true;
frame.addEventListener('load', () => {
  if (expectOwn) { expectOwn = false; return; }   // the srcdoc load we started
  expectOwn = true;                                 // the next load is the reset's own
  frame.srcdoc = frame.srcdoc;                      // a direct attribute write reloads; React's same-value srcDoc does not
});
```
