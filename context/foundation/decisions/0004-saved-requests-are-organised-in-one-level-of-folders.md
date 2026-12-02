---
adr: 0004
title: Saved requests are organised in one level of folders
status: accepted
date: 2026-11-30
deciders: author
supersedes: 0001
superseded-by: null
source: archive/saved-request-folders/raw/frame.md; conversation (2026-11-30)
produced-by: lz-adr
---

# 0004. Saved requests are organised in one level of folders

## Context

ADR 0001 kept saved requests a flat list "because rush for MVP" and named its own revisit trigger: "when the
saved-request list no longer fits on one screen". The author now reports both reasons that trigger covers. The "Saved
list too long", and the author "Want calls per API" in History (`archive/saved-request-folders/raw/frame.md`). The calls in
question are sent from saved requests ("From saved requests", author, 2026-11-30). A call already links to its saved
request by id (`savedRequestId`, `src/core/call-schema.ts:37`), so grouping saved requests also groups those calls.

The author's request names "directories for saved requests" and a History filter by "template directory", where
"template" means a saved request and "template directory" a folder the author creates (author, 2026-11-30). Imported
templates keep their own import-generated directories in the Templates tab (`prd.md:79`, `prd.md:126`). That decision is
unchanged.

## Decision

Saved requests can be placed in folders that the author creates. Folders are one level deep: a folder holds saved
requests and no folders. A saved request is in at most one folder, or in none. Calls keep linking to a saved request by
its id, and a call's folder is reached through that saved request. Tags remain unchosen.

## Alternatives

| Option | Why it lost |
|---|---|
| Keep the flat list (ADR 0001) | The list no longer serves: "Saved list too long" (author, 2026-11-30). This was ADR 0001's own revisit condition. |
| Nested folders (folders inside folders) | Offered with one level on 2026-11-30. The author chose one level. Nesting makes the History filter include sub-folders, and makes moving or deleting a folder act on a subtree. |
| Leave the depth to the change's plan | Offered on 2026-11-30 and not chosen. The author fixed the depth here, so a plan cannot introduce nesting without a superseding ADR. |
| Saved requests as templates in the Templates tab's directories | Rejected in `openapi-import` (`context/archive/openapi-import/record.md:39`): templates come from imports, are replaced by re-import, and have their own tab. Re-confirmed 2026-11-30: "template" in this request means a saved request, not an imported template. |

Tags were named as a later addition in ADR 0001 and were not considered in this decision.

## Consequences

**Gained:**
- A long Saved list can be split by the author's own grouping.
- History can select the calls sent from the saved requests in one folder, through the existing `savedRequestId` link.
- No change to what a send records is needed.

**Given up:**
- Saved requests now carry a folder. The document schema, the list UI and the store gain folder operations (create, rename, move, delete with a rule for the saved requests inside).
- One level cannot express a hierarchy such as "service / area". Nesting later means superseding this ADR.
- Templates (import directories) and saved requests (author folders) are still two different groupings in two tabs.

**Watch for:**
- **Calls without a saved-request link are in no folder.** These are calls sent after Edit of a History call (unlinked by the author's 2026-11-10 decision), from an imported template, or from a new form. A folder filter never shows them. Revisit if the author starts finding calls by API that were not sent from saved requests.
- **A folder filter answers by the saved request's current folder** unless a plan records a snapshot at send time. Moving a saved request then moves its past calls in the filter. Which one applies is a planning choice, to be stated in the plan.
- When tags are wanted, they are an addition to the saved-request document and supersede this ADR, as ADR 0001 said of directories.
