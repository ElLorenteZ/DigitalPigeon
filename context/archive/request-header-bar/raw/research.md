---
change_id: request-header-bar
produced-by: lz-research
questions: 5
updated: 2026-12-05
---

# Research: request header — save bar, request bar, Edit banner, template source

## Questions asked
1. Where are the save bar and request bar rendered, what state drives them, and which e2e locators depend on them? — **answered**
2. How does Edit of a call fill the form, and does the form know which call it copies (banner, "Open the call", "Not sent yet")? — **answered**
3. How does a template open into the form, and is its source known there? — **answered**
4. How does the URL relate to the environment's base address, and does a base/path/query splitter exist? — **answered**
5. What do screens 01, 06, 10 and 11 draw for these bars? — **answered** (read through the Pencil MCP)

## Findings

### 1. Save bar and request bar: where, what state, which locators

**Answer:** Two components in `app.tsx`: `SavedRequestBar` (name input, Folder select, Save / Save as new / New,
"Editing saved request: …" text) and the request bar inside `RequestForm` (Method select, URL input, "Copy as curl",
Send/Cancel). All their state lives in `App`; neither bar holds state of its own. Nothing tracks unsaved changes.

**Evidence**
- `src/renderer/app.tsx:1933-2004` — `SavedRequestBar`: `aria-label="Saved request name"`, `aria-label="Folder"`,
  buttons "Save", "Save as new" (disabled with no link), "New"; `data-testid="saved-request-link"` reads
  `Editing saved request: {link.name}`; errors in `data-testid="saved-requests-error"`, `role="alert"`.
- `src/renderer/app.tsx:2328-2400` — `RequestForm`'s `.request-bar`: `<select aria-label="Method">`,
  `<input aria-label="URL">`, a "Copy as curl" button, Send (`type="submit"`, disabled by `canSend`) or Cancel while
  in flight. The form's `onSubmit` sends, so Enter in the URL field sends.
- `src/renderer/app.tsx:240-262` — App state for the bar: `formFolderId`, `folderChosen`, `folderChoices`,
  `formLink {id, name}`, `savedName`; `saving` at `:595`.
- `src/renderer/app.tsx:1337-1386` — wiring: `onFolder` sets `folderChosen`; Send builds `requestOf(form)` with
  `savedRequestId` from `formLink`; Copy as curl composes the URL with `composeUrl(request.url, environment)` and
  shows the result in `CurlView` (`data-testid="form-curl"`, `:2461-2486`) under the form.
- `src/renderer/app.tsx:752` — `canSend = status?.status === 'up'`.
- e2e locator counts (text search over `e2e/`): `getByLabel('URL')` 95 uses in 21 files, most `.fill(...)` and
  `toHaveValue(...)`; `'Method'` 25 in 10; `'Saved request name'` 24 in 4; `getByLabel('Folder'` 16 in 2;
  `saved-request-link` 15 in 2; `saved-requests-error` 11 in 3; `button('Send')` 7 in 6 (exact name); "Copy as curl"
  5 in 2; "Save as new" 2 in 1; `form-curl` 3 in 2.

**Verified by:** reading; text search for locators. **Confidence:** high.

### 2. Edit of a call

**Answer:** `editCall(send)` fills the form unlinked from `formFromCall` and bumps `formIdentity`. It does not keep
the call's id anywhere, and it does not clear the previous send's result, so the response area keeps showing the
last response. The workspace shows "← Back to the call" whenever `opened` is set, which is the last call opened, not
necessarily the one being edited.

**Evidence**
- `src/renderer/app.tsx:478-523` — `editCall`: reads a multipart body page by page, `formFromCall(request,
  {storedBody, environment})`, then `formIdentity.current += 1`, `setFormLink(null)`, folder reset, `setSavedName('')`,
  `setForm(...)`, `setFormCurl(null)`, `showRequest()`. No `setResult`, no record of `send._id`.
- `src/renderer/app.tsx:1022-1027` — `editFromResults` fetches the call and calls `editCall`; it does not set
  `opened`.
- `src/renderer/app.tsx:1488` — the call panel's Edit calls `editCall(opened.send)`.
- `src/renderer/app.tsx:1326-1334` — "Back to the call" rendered when `opened` is non-null, going to `view = 'call'`.
- `src/renderer/app.tsx:2795-2796` — `shortId(id)`: first 6 and last 4 characters, as the call record's breadcrumb
  shows `#{shortId(call.send._id)}` (`:2643`). The design's banner reads "call #672e04b1…c3a9" (8 + 4).
- `src/renderer/app.tsx:2808-2866` — `ResultView` renders nothing when `result` is null; there is no "not sent"
  state.
- `src/core/form-from-call.ts` (imported `:32`) — pure; the call's environment turns a full URL back into a path
  (plan revision 2, W1 of `saved-requests-and-environments`).

**Verified by:** reading. **Confidence:** high for the code paths; the "Back to the call" mismatch after Edit from
search results is text-verified only (not run).

### 3. Template opened into the form

**Answer:** `openTemplate(id)` fills the form unlinked, like Edit. `getTemplate` returns `{id, name, request}` only;
the source name, kind and directory are in the `templateSources` list already loaded for the sidebar, keyed by
template id.

**Evidence**
- `src/renderer/app.tsx:526-554` — `openTemplate`: `pigeon.getTemplate(id)`, latest-open-wins guard, then the same
  reset as Edit (`setFormLink(null)`, folder reset, `setSavedName('')`), `setForm(got.template.request)`.
- `src/shared/ipc-contract.ts:518-528` — `GetTemplateResultSchema`: `template: {id, name, request}`.
- `src/shared/ipc-contract.ts:488-505` — `TemplateListing {id, directory, name, method, path, badge}` inside
  `TemplateSource {id, name, kind, importedAt, templates}`.
- `src/renderer/app.tsx:208` — `templateSources` state, filled by `refreshTemplates` (`:407-420`).

**Verified by:** reading. **Confidence:** high.

### 4. URL and the environment's base address

**Answer:** The URL field holds either a path (starts with `/`) or a full URL, as typed. A path is joined to the
selected environment's `baseUrl` only when sending or exporting curl. `src/core/url.ts` has `isPath`, `composeUrl`,
`pathFor` and `environmentForUrl`; nothing splits a URL into base, path and query for display.

**Evidence**
- `src/core/url.ts:30-41` — `isPath`, `composeUrl` (throws `NoActiveEnvironmentError` for a path with no
  environment, `InvalidPathError` for dot segments).
- `src/core/url.ts:71-79` — `pathFor(url, environment)`: the path that composes back to a full URL.
- `src/core/url.ts:81-` — `environmentForUrl`: the environment a full URL belongs to, longest base wins.
- `src/renderer/app.tsx:1079-1095` — `followDetected`: after a send of a full URL recorded under another
  environment, the select moves to it. No notice is shown; screen 11's card "Full URL recorded under an environment"
  draws one ("Recorded under staging · selector moved to staging").

**Verified by:** reading. **Confidence:** high.

### 5. What the design draws

**Answer** (Pencil MCP, `~/Documents/digital-pigeon.pen`):
- **Save bar** (06 `k76lf`, 10 `WyZaH`): icon; folder select ("Orders" / "No folder") with chevron; "/" separator;
  name field ("Create order (express)" / placeholder "Name this request to save it"); "Unsaved changes · body" in
  warn colour with a dot (06), or a chip "not linked to a saved request" (10); spacer; New and Save as new as icon +
  text; Save on a raised background.
- **Request bar** (01 `SNYgP`): one field on `surface` holding the method select (method in its colour, JetBrains
  Mono 13) and the URL text drawn in three runs — base `http://localhost:8080` muted (#8B929D), path `/api/orders`
  bright (#E7E9EC), query `?dryRun=false` violet (#A78BFA); a "curl" button with an icon; Send in accent with an icon.
- **Edit banner** (10 `l9AThI`): info-tinted row: icon; "Editing a copy of" + `call #672e04b1…c3a9` (mono) + "· GET
  /api/orders/1287 · 200 · 14:29:10"; second line "The recorded call stays as it was. Send creates a new call. Save
  makes a new saved request from this form."; button "Open the call". The response area (`nGuQL`) reads "Not sent
  yet" / "Send records a new call and shows its response here. The call this copy came from is not changed."
- **Screen 11** cards for these bars: "Opened from a template" (`Sso3t`) — notice "From Orders API / orders / POST
  /orders" and "Opened unlinked: editing never changes the template, and re-importing the spec replaces it. Save makes
  a saved request."; "Full URL recorded under an environment" (`AXPRb`) — notice above; "Nothing can be sent from this
  tab" / "Send stays disabled until the database is configured" (database state).

**Verified by:** Pencil `Get` visitor over nodes `pyg23`, `QBv1t`, `j3lWok`, `d7Mff`. **Confidence:** high for
content and colours; spacing and icon names not read.

## What the code does not say

- **The form has no baseline.** "Unsaved changes" needs to know what the form was when opened or last saved; App
  keeps only the current form. `formIdentity` marks replacement, not content. The design names the changed part
  ("· body"), so a baseline per section (method/URL, query, headers, body) would be needed. Nothing in the app or
  the archive decides when a form counts as changed (typing back the original text, a body type switch with no text,
  a template form never saved).
- **The URL field is the e2e contract.** 95 uses fill it and read its value through `getByLabel('URL')`. A coloured
  URL drawn in a non-input element loses `fill` and `toHaveValue`; a text input cannot colour runs of its own text.
- **A path URL has no base in the field.** The design's dimmed base address is not in `form.url` when the form holds
  a path; it comes from the selected environment and changes when the select changes. With a full URL the base is in
  the text itself, and which part counts as "base" (the scheme and host, or an environment's `baseUrl` when one
  matches) is not drawn.
- **Edit forgets its call.** The banner needs the call's id, method, path, status and time; `editCall` receives the
  whole `send` but keeps none of it. `formIdentity` and every other replacement (New, open saved, template) would
  have to clear whatever is kept, as they now clear `formLink`.
- **The response area outlives the form.** After Edit, New, a template or a saved request, `result` still holds the
  last send's response. "Not sent yet" applies to the Edit copy in the design; for the other replacements nothing is
  drawn.
- **Icons.** The app has no icon set; the only SVG is the logo (`app.tsx:1564`). The design's icons are lucide
  names. No dependency or decision covers icons (`tech-stack.md` has no entry).
- **Exact button names.** Specs locate Send and others with `exact: true`; an icon inside a button changes nothing
  if it is `aria-hidden`, but a visible label change ("curl" for "Copy as curl") changes the accessible name.

## Surprises

1. **"Unsaved changes" is new behaviour.** The roadmap lists the save bar as a restyle, and M3 excludes new
   behaviour ("Where the design shows behaviour the app does not have, the slice lists it under decisions"). The app
   has no change tracking at all; this needs the author's decision, as the roadmap rule requires.
2. **"Back to the call" after Edit from search results points at a different call** — `editFromResults` does not set
   `opened` (`app.tsx:1022-1027`), so the button returns to whatever call was opened last, or is absent. The
   banner's "Open the call" replaces this; text-verified only.
3. **The detected-environment notice is drawn but not built.** `followDetected` moves the select silently; screen 11
   draws a notice. Building it is new behaviour by the same rule.
4. **The design's call id is longer than the app's** (`#672e04b1…c3a9`, 8+4, against `shortId`'s 6+4).
5. **The curl button's visible label is "curl"** in the design, against "Copy as curl" in the app and in 5 spec uses.

## Prior art found

- `context/archive/body-code-editor/record.md` — the form is the only source of truth; `formIdentity` (`replaced`)
  marks replacement and drives the body editor's rebuild. Still holds; any state the banner keeps follows the same
  replacement points.
- `context/archive/workspace-shell/record.md:41` — journeys assert on accessible names; most of that slice's cost was
  porting locators. Applies to the URL and save-bar labels here.
- `context/archive/saved-requests-and-environments/record.md` — Edit of a call is unlinked (author 2026-11-10); a
  path is sent to the selected environment.
- No archive record or ADR decides unsaved-change tracking or an icon set.

## Unanswered

- **Which URL part is dimmed for a full URL** that matches no environment, and whether the dimmed base for a path
  follows the select live. The design draws one example; settling it needs the author or a second drawn state.
- **Whether "Not sent yet" applies to New, templates and saved requests**, or only to an Edit copy. Screen 10 draws
  it for Edit only.
- **How a coloured URL can stay a fillable, labelled input** (overlay behind a transparent input, a single-line
  Monaco, or a contenteditable). Settling the trade-offs (caret, selection, IME, e2e `fill`) is a spike or a plan
  decision, not readable from the code.
- **Icon source** — an icon package or inline SVG paths; CSP impact of either not checked.
