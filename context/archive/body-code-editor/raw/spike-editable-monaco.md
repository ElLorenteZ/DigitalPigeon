---
produced-by: lz-spike
assumption: "An editable Monaco 0.57 editor in this renderer, under the production CSP, starts with no pageerror or CSP violation (A1); holds and edits a 2 MiB one-line body without hanging (A2); can be given its text from Playwright without a production test hook or the system clipboard (A3); keeps CRLF for a CRLF-only body, including typed line breaks (A4)."
verdict: holds for A1, A2, A4; A3 holds only through a paste event — keyboard.insertText fails
timebox: 90 min / 15 min
versions: monaco-editor 0.57.0, Google Chrome 157 (Playwright channel chrome), @playwright/test as in package-lock, macOS arm64
updated: 2026-12-04
---

# Spike: editable Monaco in this renderer

## Assumption

Plan assumptions A1–A4 (`plan.md`), tested together in the built app (`npm run build`, served by
`launchWithTestDatabase()` with the production CSP and a `dp_test_*` database).

## Prediction (written before running)

Author: "Works, but slow — inserting 2 MiB takes seconds; editing after that is usable. A1 and A4 hold."
Added before running: `page.keyboard.insertText` gets short and 2 MiB text in as one input event (A3 holds).
Confidence: medium.

## What happened

The form's textarea was replaced in `app.tsx` by a throwaway editable editor (`monaco.editor.create`, `readOnly:
false`, `ariaLabel: 'Body text'`, model rebuilt only when the form text differed from what the editor last wrote,
`onDidChangeContent` → form). A throwaway spec in `e2e/` drove it, recording `pageerror`, `console` errors and
`__cspViolations` throughout, and sent each body to the capture server.

| Measurement | Result |
|---|---|
| Short JSON typed with `insertText`, sent | `{"a":1,\n"b":"é"}` received as typed |
| `getByLabel('Body text')` | finds 1 element (the editor) |
| `pageerror` / console errors / CSP violations, every run | none |
| `model.setValue` of 2 MiB + 4 chars, one line, wrap on | 64 ms |
| Paste event (synthetic `ClipboardEvent` with a `DataTransfer`) on `.native-edit-context`, 2 MiB one line | 79 ms; model length 2,097,156 |
| Typing `XY` at the end after that paste | 98 ms; 2,097,158 bytes sent, ending `zzTAILXY` |
| Typing `XY` at the end after a 2 MiB `setValue` (as Edit or an open loads it) | 94 ms; sent correctly |
| JS heap after the 2 MiB body | about 33 MB |
| `keyboard.insertText`, EditContext path | 1,000 chars 91 ms · 5,000 264 ms · 10,000 1.1 s · 20,000 3.5 s · 40,000 13.6 s · 70,000 41 s · 100,000 and 2 MiB: **target crashed** |
| `keyboard.insertText`, textarea path (`editContext: false`) | 10,000 1.05 s · 70,000 43 s · 2 MiB: **target crashed** |
| Synthetic paste on Monaco's hidden `textarea` (EditContext on) | ignored; model unchanged |

Line endings, each body opened from a saved request; "unchanged" is a Send with no edit, "edited" is Send after
End, Enter, `x`:

| Held text | Model EOL | Unchanged send | Edited send |
|---|---|---|---|
| `line1\r\nline2` | CRLF | identical | `line1\r\nline2\r\nx` |
| `a\r\nb\nc` (mixed, one of each) | LF | identical | `a\nb\nc\nx` |
| `﻿abc\r\ndef` | CRLF | identical | `abc\r\ndef\r\nx` (BOM gone) |
| `a\rb` (lone CR) | CRLF | identical | `a\r\nb\r\nx` |

## Verdict

- **A1 holds.** No `pageerror`, console error or CSP violation in any run, editable and read-only editors together.
- **A2 holds.** A 2 MiB one-line body loads (64 ms) or pastes (79 ms) and is edited at the end in under 100 ms.
- **A3 holds only through a paste event.** `keyboard.insertText` grows faster than linearly and crashes the tab at
  100,000 characters, in both input paths. A synthetic paste event on the EditContext element sets 2 MiB in 79 ms
  without a test hook in production code and without the system clipboard.
- **A4 holds.** A CRLF-only body opens a CRLF model and typed line breaks are CRLF. An unchanged body is never
  rewritten, because no content-change event fires when the component builds the model.

## Surprises

1. **The prediction was wrong in direction.** The 2 MiB body is not slow in the editor; Playwright's
   `keyboard.insertText` is the slow and crashing part, from about 10,000 characters.
2. **Monaco 0.57 uses Chrome's EditContext by default** (`editContext` option, default `true`,
   `node_modules/monaco-editor/esm/vs/editor/common/config/editorOptions.js:3211`; used when
   `env.editContextSupported`, `:711`). Input and paste go to a `div.native-edit-context`, not the hidden textarea; a
   paste dispatched on the textarea is ignored.
3. **Mixed line endings with one of each open an LF model** (`a\r\nb\nc` → LF), while a lone CR opens CRLF. Monaco's
   own detection is not "majority" in a way the plan can rely on; the plan's rule should set the model's EOL itself.
4. **The BOM is dropped from the editor text on the first edit**, as `editor-and-formatting/record.md:73` said; the
   CRLF beside it is kept.
5. **The first spike locator clicked outside the viewport**: `mouse.click` at a `boundingBox` point below the fold
   types nowhere, silently. Clicking `.view-lines` through a locator scrolls first.

## What this means for the plan

- A1, A2 and A4 are verified for the cases in "Not tried" below. A3 changes how e2e enters text: short bodies may use
  `keyboard.type`/`insertText` (under about 5,000 characters); long bodies use a paste event dispatched on
  `.native-edit-context`, or reach the form through a saved request or Edit. The 2 MiB scenario in
  `bodies.spec.ts:437-441` moves to the paste helper.
- Phase 2's rule should set the model EOL explicitly (`model.setEOL`) from the held text rather than rely on Monaco's
  detection (surprise 3).
- The `ariaLabel: 'Body text'` option keeps `getByLabel('Body text')` usable for focus and visibility checks (A6).
- Locator-based clicks for focus, not coordinate clicks (surprise 5).

## Not tried

- A real paste from the operating system clipboard (Cmd+V): it would overwrite the system clipboard (AGENTS.md). The
  synthetic event runs the same `paste` handler with an untrusted event; a trusted paste was not run.
- Bodies over 2 MiB (the 16 MB T1.5 range) in the editable editor; memory beyond 33 MB heap.
- Typing in the middle of a 2 MiB line, undo of a 2 MiB paste, select-all and delete of 2 MiB.
- `wordWrap: 'off'` for the 2 MiB body (only `on` was measured after the crash runs).
- XML language in the editable editor (JSON and plaintext only).
- Firefox or Safari; only Chrome 157 with EditContext support.
- A5 (today's textarea and CRLF): the textarea was replaced before measuring.
- React StrictMode double mount with the editable editor (`npm run dev`); only the built app ran.

## Code

Deleted: the editor patch in `src/renderer/app.tsx` (restored with `git checkout`), `e2e/zz-spike.spec.ts`, its
`test-results/` folders; `npm run build` rerun so `dist/` no longer holds it (`grep -c SpikeEditor dist/ui/assets/*.js`
finds none). Fragments worth keeping:

```ts
// 2 MiB into the editor from a test, without the system clipboard or a production hook.
await page.evaluate((t) => {
  const el = document.querySelector('[data-testid="…"] .native-edit-context') as HTMLElement;
  el.focus();
  const data = new DataTransfer();
  data.setData('text/plain', t);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
}, text);
```

```ts
// Focus the editor: a locator click scrolls into view; a mouse click at a boundingBox point may land off-screen.
await page.getByTestId('…').locator('.view-lines').click();
```
