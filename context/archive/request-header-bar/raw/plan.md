---
change_id: request-header-bar
produced-by: lz-plan
revision: 3
created: 2026-12-05
updated: 2026-12-05
inputs: change.md, research.md, roadmap.md (M3), test-strategy.md, lessons.md, archive/body-code-editor, archive/workspace-shell
---

# Plan: Restyle the request header — save bar, request bar with coloured URL, and the Edit banner

## Decisions taken in this session (author, 2026-12-05)

- Unsaved changes: **"Build it, naming the part"** — the save bar shows "Unsaved changes · <parts>" when a form
  linked to a saved request differs from what was opened or last saved.
- Icons: **"lucide-react package"** — added as a dependency and recorded in `tech-stack.md`.
- Keyboard shortcuts: **"None"** — Enter in the URL already sends through the form's submit (`app.tsx:2356-2361`).
- Also built: **dimmed environment base before a path**, the **detected-environment notice**, the **template source
  notice** (screen 11 cards `AXPRb`, `Sso3t`).

## Revision 2 (2026-12-05, from `/lz-plan-review`)

- R1 (blocking): a result is tagged with the `formIdentity` it was sent from; the not-sent panel shows unless the
  result on hand belongs to the current form. Phase 3 adds a scenario for a send in flight during Edit.
- R2 (blocking): the unlinked chip moves to phase 3, which adds `origin`. It shows for an Edit copy only, as screen 10
  draws; phase 2 no longer checks it.
- R3: the baseline after a save is the store's answer (`done.name`, trimmed); the name field is set to it.
- R4: folder counts as changed only when chosen and different from the baseline's folder.
- R5: the detected notice is cleared in the environment select's `onChange`, not in `chooseEnvironment`, which
  `followDetected` itself calls (`app.tsx:1094`).
- R6: the banner's path and status rules are stated (Approach).
- R7: phase 1's dimmed-base scenario is shown red with the prefix removed.
- R8: the template notice skips empty segments.

## Revision 3 (2026-12-05, from the second `/lz-plan-review`)

- Q1 (blocking): a Replay landing while the form is an Edit copy. Author: "Show replay result, keep banner". A result
  is tagged with its origin, `{form: formIdentity}` for Send and `{replay: sendId}` for Replay; the not-sent panel
  shows only while no result is on hand that is either from the current form or a replay started after the Edit.
  The banner stays, since the form is still the copy. Phase 3 adds a scenario.
- Q2: `changedParts` compares a file part's `bytes` by length and contents, never through `JSON.stringify`.
- Q3: after a save, the name field is set to `done.name` only when it still holds the name that was submitted.
- Q4: `openSaved` sets the form and the baseline from the same `savedRequest`; phase 2 checks "open → no marker".

## Approach

The form stays the only source of truth (`archive/body-code-editor/record.md`); everything new here is state that
describes the form, set and cleared at the same replacement points that already bump `formIdentity`
(`app.tsx:514`, `:543`, `:577`, `:631`): New, open saved, open template, Edit. Three such pieces are added to `App`:

- **`baseline`** — the saved request's content as opened or last saved (name, folder, method, URL, query, headers,
  body). Set by `openSaved` and by a save that finishes for the same `formIdentity`; cleared by every other
  replacement. A pure function `changedParts(baseline, current)` returns the parts that differ, in the order
  name, folder, method, URL, query, headers, body; the save bar shows "Unsaved changes · " and the parts joined with
  ", " when the list is not empty. Folder counts only when the select was changed (`folderChosen`, `app.tsx:249`), as
  Save only sends it then. Comparison is structural on the `RequestForm` shape (`ipc-contract.ts:98`), so typing a
  value back to the original clears the marker. A multipart file part's `bytes` (`Uint8Array`) compares by length
  and then contents, never through `JSON.stringify`. `openSaved` sets the form and the baseline from the same
  `savedRequest`, so an opened request shows no marker.
- **`origin`** — where an unlinked form came from: `{kind: 'call', sendId, method, path, status, sentAt}` set by
  `editCall`, or `{kind: 'template', sourceName, directory, method, path}` looked up in `templateSources`
  (`app.tsx:208`) by template id in `openTemplate`. Cleared by New and open saved. It drives the Edit banner
  (screen 10 `l9AThI`), the unlinked chip in the save bar (`WyZaH`), and the template notice (`Sso3t`).
- **`detected`** — set by `followDetected` (`app.tsx:1079-1095`) when it moves the select: the environment's name.
  Shown as the notice in screen 11 `AXPRb`. Cleared at the next send, any form replacement, or the user changing the
  Environment select (its `onChange`; not inside `chooseEnvironment`, which `followDetected` calls itself,
  `app.tsx:1094`).

Details settled in revision 2:
- **Baseline after a save** is what the store answered: the trimmed name (`saved-request-store.ts:96-99`) from
  `done.name`, the submitted request and folder. The name field is set to `done.name` when it still holds the name
  that was submitted (typing during the save is kept), so a padded name does not read as unsaved. Folder counts as changed only when `folderChosen` is true and the select differs from the
  baseline's folder.
- **Results carry their origin** (revision 3). `run` (`app.tsx:434-455`) is shared by Send and Replay
  (`:1479-1487`); each records next to its result either `{form: formIdentity}` (Send, the identity when Send was
  pressed) or `{replay: sendId}` with a sequence number taken when the replay started. For an Edit copy the
  not-sent panel shows until a result arrives that is from the current form, or from a replay started after the
  Edit; such a result replaces the panel and the banner stays (author: "Show replay result, keep banner"). A send
  still in flight from an earlier form does not replace the panel. Bulk Resend (`resendCalls`, `:995`) calls
  `pigeon.replay` directly and sets no result; unchanged.
- **Banner text.** Path: for a recorded URL that parses, its pathname and search; otherwise the URL as recorded.
  Status: the response status code when the completion has one; otherwise the state as the call record words it
  (`stateText`, `app.tsx:2802`) or the completion's error code (for example `timeout`). Time: the send's `sentAt` as
  a local time, as the History row shows it.
- **Template notice** joins source name, directory and "METHOD path" with " / ", leaving out empty parts (a template
  at the root of its source has an empty `directory`).

Edit also clears `result` (and the picked response), so the response area shows the "Not sent yet" panel
(screen 10 `nGuQL`) while `origin.kind === 'call'` and nothing has been sent from the copy. Sending replaces it with
the response as today; the banner stays while the form is the copy.

The request bar keeps a real `<input aria-label="URL">`, because 95 e2e uses fill it and read its value
(research §1). Colour comes from a mirror: the input's text is transparent with a visible caret, and an
`aria-hidden` layer behind it draws the same text in runs — path bright, query (from the first `?`) violet. When the
URL is a path and an environment is selected, the environment's `baseUrl` (without trailing `/`) is drawn dimmed as a
separate `aria-hidden` prefix before the input; it is not part of the value. A full URL is drawn without a dimmed
base, as screen 11 `AXPRb` draws one. The split is a pure function `urlRuns(url, environment)`. Scrolling of a long
URL is mirrored with the input's `scrollLeft`.

Buttons keep their accessible names so specs keep working: the curl button shows "curl" with a `terminal` icon and
keeps `aria-label="Copy as curl"`; Send keeps "Send". Icons are `aria-hidden`. The save bar's
`data-testid="saved-request-link"` element keeps its text "Editing saved request: <name>" as visually hidden text
beside the bookmark icon (15 assertions in `saved-requests.spec.ts` and `search.spec.ts`); the design shows the link
only through the accent bookmark and the name field.

`SavedRequestBar` and the request bar move out of `app.tsx` into `src/renderer/request/save-bar.tsx` and
`src/renderer/request/request-bar.tsx`; the banner, not-sent panel and notices go to
`src/renderer/request/form-origin.tsx`. Pure functions go to `src/renderer/request/form-state.ts` (`changedParts`,
`urlRuns`, notice texts) with unit tests. `RequestForm` stays in `app.tsx` and renders `RequestBar` (slice 3 moves it,
review F4 of `body-code-editor`).

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Colour the URL in a single-line Monaco editor | Replaces the input that 95 e2e uses fill and read (`getByLabel('URL')`); Monaco's input path needed a paste helper in slice 1; Enter-to-send and the form submit would need re-wiring. |
| `contenteditable` URL with coloured spans | No `value` for specs; caret and IME handling on re-render are the known weak point of contenteditable; loses native input behaviour (undo, autofill off). |
| Colour the URL only while the field is not focused | Simpler, but the colours vanish while typing, which is when the design's base/path/query split is most useful. Kept as the fallback if A1 fails. |
| Dim the base of a full URL too (origin, or a matching environment's `baseUrl`) | Screen 11 `AXPRb` draws a full URL recorded under an environment entirely bright; dimming is drawn only for the environment prefix of a path (screen 01). |
| Track unsaved changes with a dirty flag set on any `onChange` | Typing a value back does not clear it, and it cannot name the part; the baseline compare costs one pure function. |
| Show "Unsaved changes" for unlinked forms too (Edit copy, template, New) | Screen 10 draws the unlinked chip instead for an Edit copy; an unlinked form has nothing to be unsaved against. |
| Inline SVG paths instead of lucide-react | Offered; author chose the package. |
| Keep "Editing saved request: …" visible | Not in screens 06 or 10; kept only as visually hidden text so 15 assertions keep their meaning. |
| Show the design's 8+4 call id in the banner | The breadcrumb uses `shortId` (6+4, `app.tsx:2795`); one id format across the app until slice 5 restyles the call record. |

## Out of scope

- Keyboard shortcuts (author: "None").
- The "Back to the call" button above the form (`app.tsx:1326-1334`) and its mismatch after Edit from search
  results (research, surprise 2): left as is; the banner's "Open the call" goes to the edited call. Slice 5 decides
  the navigation buttons.
- "Not sent yet" after New, a template or a saved request: screen 10 draws it for an Edit copy only. The previous
  response stays for those, as today.
- Unsaved tracking for unlinked forms, and a warning before New or an open discards unsaved changes (not drawn).
- The database "Nothing can be sent from this tab" card (screen 11): a status-bar state, slice 10.
- Query, Headers, Form and Multipart editors; moving `RequestForm` (slice 3). Response panel restyle (slice 4).
- Any change under `src/core/` or `src/server/`.

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | A transparent-text input over an `aria-hidden` mirror stays aligned in Chrome while typing, selecting and scrolling a URL longer than the field (same font, padding, `scrollLeft` copied on `scroll`/`input`/`select`). | Colours drift from the caret. | no — fallback recorded (colour only when not focused); phase 1 checks alignment with a long URL in a screenshot. |
| A2 | lucide-react renders inline SVG elements only (no fonts, no `style` attributes blocked by the CSP, no runtime fetch). | CSP violations in `body-safety.spec.ts`. | yes — checked in phase 1 by the full e2e run's `securitypolicyviolation` recording; cheap to check, so no spike. |
| A3 | `templateSources` holds the opened template's listing when `openTemplate` runs (the sidebar lists from it). | Notice has no source; falls back to the template's name only. | no |
| A4 | `opened.completion` (call panel) and `getCall` (search results) give the status and time the banner needs. | Banner shows method and path without status. | no |

## Phases

### Phase 1 — The request bar matches screen 01: one field with method and coloured URL, curl and Send with icons

- **Changes:** add `lucide-react` (`package.json`); `src/renderer/request/form-state.ts` with `urlRuns(url,
  environment)` → `{base?, path, query?}`; `src/renderer/request/request-bar.tsx` (method select, base prefix, URL
  input with mirror, curl and Send/Cancel buttons); `RequestForm` (`app.tsx:2350-2384`) renders it; CSS in
  `src/index.css`; `tech-stack.md` records lucide-react.
- **Verification:**
  - `npx vitest run --project unit src/renderer/request/form-state.test.ts` — `urlRuns` cases: full URL, path with
    and without environment, query, `?` in path only, empty, trailing `/` in `baseUrl`.
  - `npm run build && npx playwright test e2e/shell.spec.ts e2e/environments.spec.ts e2e/edit-and-export.spec.ts` —
    pass; a new scenario in `e2e/request-header.spec.ts` checks the dimmed base shows the selected environment's
    `baseUrl` before a path and follows a select change, and is gone for a full URL.
  - `npm run test:e2e` — no CSP violation recorded (A2).
  - Screenshot of the request bar with a long URL scrolled to its end, compared with screen 01 (A1).
  - The dimmed-base scenario shown red with the prefix removed (standing rule).
- **Done when:** the commands pass and the screenshot shows the mirror aligned.
- **Executor:** `urlRuns` — lz-tdd; the bar — lz-build; the dimmed-base scenario — lz-e2e (T2.5 covers composition;
  display only).

### Phase 2 — The save bar matches screens 06 and 10, with "Unsaved changes · <parts>"

- **Changes:** `changedParts` in `form-state.ts`; `src/renderer/request/save-bar.tsx` (bookmark icon accent when
  linked and faint when not, folder select with icon, "/", name field, unsaved marker, New / Save as new / Save with
  icons, hidden link text); `baseline` state in `App` set in `openSaved` (`app.tsx:557-592`) and after a save with an
  unchanged `formIdentity` (`:621-625`), cleared in `editCall`, `openTemplate`, `newForm`, and when the linked request
  is deleted (`:663`, `:690`).
- **Verification:**
  - `npx vitest run --project unit src/renderer/request/form-state.test.ts` — `changedParts`: no change, each part
    alone, several parts in order, a value typed back, folder only when chosen and different, body type switch with
    the same text, file parts with equal and with different bytes.
  - `npm run build && npx playwright test e2e/saved-requests.spec.ts e2e/search.spec.ts e2e/request-header.spec.ts`
    — pass; new scenarios: open a saved request → no marker; edit the body → "Unsaved changes · body"; Save → marker gone; edit
    the URL then type it back → marker gone; a padded name saved → no marker; folder changed then changed back →
    no marker; an Edit copy shows no marker.
  - Each new scenario shown red with the behaviour it protects removed (standing rule).
- **Done when:** the commands pass, with the red runs recorded.
- **Executor:** `changedParts` — lz-tdd; the bar and state — lz-build; scenarios — lz-e2e.

### Phase 3 — Edit of a call shows the banner, "Open the call" and "Not sent yet"

- **Changes:** the unlinked chip "not linked to a saved request" in the save bar while `origin.kind === 'call'`
  (screen 10 `WyZaH`); results tagged with the sending `formIdentity` (R1); `origin` state (call kind) set in `editCall` (`app.tsx:478-523`), with status and time passed from the
  call panel (`:1488`) and `editFromResults` (`:1022-1027`); `editCall` clears `result` and the picked response;
  `form-origin.tsx` renders the banner (screen 10 `l9AThI`) and the not-sent panel (`nGuQL`); "Open the call" calls
  `openCall(sendId)`.
- **Verification:**
  - `npm run build && npx playwright test e2e/edit-and-export.spec.ts e2e/search.spec.ts e2e/request-header.spec.ts`
    — pass; new scenarios: Edit from the call record shows the banner with `#shortId`, method, path, status and the
    not-sent panel; Send replaces the panel with the response and keeps the banner; New removes the banner; "Open the
    call" from a copy made from search results opens that call (not the last opened one); a second Edit while the
    first is loading shows the second call's banner (T2.10); the copy shows the unlinked chip; Edit while a send is held in flight
    by a local server that answers on request (the pattern in `e2e/panel-actions.spec.ts:23`) keeps "Not sent yet" after that send completes; a call with no response
    (interrupted or timed out) shows its state in the banner's status slot; a Replay from the call record while the
    form is an Edit copy shows the replay's response in place of "Not sent yet" and keeps the banner.
  - Each new scenario shown red with its behaviour removed.
- **Done when:** the commands pass, with the red runs recorded.
- **Executor:** lz-e2e (T2.9, T2.10: a flow across views); state wiring — lz-build.

### Phase 4 — A template names its source; a detected environment is announced

- **Changes:** `origin` (template kind) in `openTemplate` (`app.tsx:526-554`); `detected` state set in
  `followDetected` (`:1079-1095`), cleared at the next send, a form replacement, or `chooseEnvironment` from the
  select; both notices in `form-origin.tsx` with the texts of screen 11 `Sso3t` and `AXPRb`.
- **Verification:**
  - `npm run build && npx playwright test e2e/templates.spec.ts e2e/environment-history.spec.ts e2e/request-header.spec.ts`
    — pass; new scenarios: opening an imported template shows "From <source> / <directory> / <METHOD> <path>" and
    the unlinked text; New removes it; sending a full URL under another environment shows "Recorded under <env> ·
    selector moved to <env>"; changing the select removes it.
  - Each new scenario shown red with its behaviour removed.
- **Done when:** the commands pass, with the red runs recorded.
- **Executor:** lz-e2e; state wiring — lz-build.

### Phase 5 — The header matches screens 01, 06, 10 and 11; every gate green; records updated

- **Changes:** CSS adjustments from the comparison; `test-strategy.md` coverage cells for T2.9/T2.10 rows that the new
  scenarios cover; roadmap slice 2 status.
- **Verification:**
  - Screenshots from an e2e run on the seeded test database of: a linked saved request with unsaved changes (06), an
    Edit copy before sending (10), a template opened (11), the detected notice (11); compared with the design side
    by side and stored in the change folder.
  - `npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run build && npm run test:e2e`
    — all pass; `body-safety.spec.ts` records no CSP violation.
  - `LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support` prints nothing (standing rule).
- **Done when:** the commands pass and the four screenshots are recorded with any remaining difference listed.
- **Executor:** lz-build.

## Risks the reviewer should check

- `baseline` and `origin` must be cleared at every replacement point; a missed one shows a stale banner or marker
  for another form. Phase 2 and 3 scenarios cover New, open saved, template and Edit; delete of the linked request is
  covered by an existing spec path only.
- Clearing `result` on Edit changes what the response area shows after Edit; specs that read the previous response
  after Edit would fail (to be found in phase 3's run).
- R1's result tagging changes `run` (`app.tsx:434-455`), shared by Send and Replay; a replay's result must still
  show in the workspace as today (`panel-actions.spec.ts`).
