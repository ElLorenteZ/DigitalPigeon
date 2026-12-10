---
change_id: system-states
produced-by: lz-build
plan: plan.md
updated: 2026-12-09
---

# Progress: System states sweep

## Phase 1 — State notices; ERR record

- **Executor:** lz-e2e
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

**Changed:** `src/renderer/state-notice.tsx` (`StateNotice`); `app.tsx` `SystemNotice`, `InFlightNotice`;
`result-view.tsx` not-recorded card; `templates-view.tsx` parse-error card ("Not a valid WSDL / OpenAPI file —
nothing was imported") and the generate-error card; `search-view.tsx` empty result ("Nothing here yet"); `saved-list.tsx`
refusal explanation; `curl-view.tsx` copied line; `body-view.tsx` "Showing … of … · stored in full";
`completion-view.tsx` ERR branch with Recorded chip and Request as sent. `index.css` — warn / err tones, waiting line.
Specs: assertions added in `server-unreachable`, `responses`, `templates`, `search`, `saved-requests`,
`request-header`, `bodies`; new scenarios "a database that is down or not configured says so above the response, with
what to do" and "a network error shows its Recorded chip and the request it sent".

Red runs (mutation counted, rule 9):

```
system notice off (count=1):   Expected substring: "Nothing can be sent from this tab"
in-flight notice off (1):      Expected substring: "Already in History as “in flight”"
ERR chip off (1):              Expected substring: "#"   > 337 | … response-recorded …
not-recorded text (1):         Received: "… it is not in History and cannot be sent. …"  (first attempt removed a
                               sentence the assertion does not read and passed; redone on the asserted text)
parse-error lead (1):          Expected substring: "nothing was imported"  (first attempt: count=2, not run; redone)
search empty lead (1):         Expected substring: "Nothing here yet"
folder explanation (1):        Received: "… already exists Names: Orders and orders are the same folder. …"
paged line (1):                Received string:  "Showing 1.0 MiB of 17.0 MiB · kept in full"
```

PASS. **Drift:** decision — `plan.md` written during the build.

## Phase 2 — Gates; card → scenario map

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-12-09
- **Finished:** 2026-12-09

```
$ npm run typecheck && npm run lint && npx oxfmt --check src e2e
(0 errors, 0 warnings)
$ npm run test:unit            Tests  566 passed (566)
$ npm run test:integration     Tests  449 passed (449)
$ npm run test:e2e             185 passed (2.3m)
$ LC_ALL=C grep -rln $'\xef\xbb\xbf' src e2e test-support
(no output; exit 1)
```

| Card | Screen | Scenario |
|---|---|---|
| Database not running | 03 | `server-unreachable.spec.ts` "a database that is down or not configured…" |
| Request in flight | 03 | `request-header.spec.ts` "the banner follows a copied call that was still in flight…" |
| Response received, not recorded | 03 | `responses.spec.ts` "a response that was received but not recorded…" |
| Raw view & byte order mark | 03 | `bodies.spec.ts` (BOM scenarios, response-panel) |
| Large body, paged | 03 | `bodies.spec.ts` "a 17 MiB response can be read to its end with Load more" |
| Copied as curl | 03 | `edit-and-export.spec.ts` (command shown; the clipboard line depends on the browser's permission) |
| Spec could not be read | 03 | `templates.spec.ts` "an invalid file says where it failed…" |
| No calls match the filters | 03 | `search.spec.ts` "an empty result says so and offers to clear the filters" |
| Call deleted, with undo | 03 | `delete.spec.ts` |
| Delete a folder, confirmed in place | 11 | `saved-sidebar.spec.ts` |
| Rename refused | 11 | `saved-requests.spec.ts` "create a folder…" (duplicate name) |
| Status filter, open | 11 | `status-filter.spec.ts` |
| Opened from a template | 11 | `templates.spec.ts` "a template opens into the form…" |
| Call outside the selected environment | 11 | `environment-history.spec.ts` |
| Server not answering | 11 | `server-unreachable.spec.ts` "a status check the server does not answer…" |
| Database not configured | 11 | `server-unreachable.spec.ts` "a database that is down or not configured…" |
| No saved requests yet | 11 | `saved-sidebar.spec.ts` |
| Full URL recorded under an environment | 11 | `environments.spec.ts` (detected notice) |

PASS. **Drift:** none.

## Code review fixes — pass 1 (2026-12-09)

9 findings. Fixed: import-error lead "Import failed — nothing was imported" (no "fix the file"); not-recorded card no
longer claims the call is absent from History or names a cause, and drops the repeated message; the in-flight History
claim shows only once History lists a call in flight, and not beside the Not-sent panel; the ERR "Request as sent"
is a disclosure button, not a lone tab; a read failure gets its own lead; the paged line adds the bytes left when both
sizes round alike. Accepted: "Nothing here yet" (screen 03's wording); folder-name explanation keyed on the server's
message text (a code needs `src/core`).

```
$ npx playwright test e2e/responses.spec.ts e2e/request-header.spec.ts e2e/templates.spec.ts e2e/bodies.spec.ts \
    e2e/server-unreachable.spec.ts e2e/request-editors.spec.ts
  57 passed (43.0s)
```

No red runs and no full suite were run on these fixes (usage limit reached); no review pass on them.

## Owed verification, run on `main` at `92ba89f` (2026-12-10)

```
$ npm run typecheck && npm run lint      0 errors, 0 warnings
$ npm run test:unit                      Tests  566 passed (566)
$ npm run test:integration               Tests  449 passed (449)
$ npm run test:e2e                       185 passed (2.4m)
red — History claim never shown (count=1):
    Expected substring: "Already in History as “in flight”"
    Received string:    "Waiting for response… 4.8 s"
    > 477 |   await expect(window.getByTestId('in-flight')).toContainText(
red — ERR disclosure never opens (count=1):
    Error: expect(locator).toBeVisible() failed
    > 339 |   await expect(result.getByTestId('sent-request-headers')).toBeVisible();
```

The review's F1 is closed by this entry.
