---
change_id: saved-request-folders
title: Folders for saved requests, and History filtered by template or folder
status: closed
ticket: null
created: 2026-11-30
updated: 2026-12-02
closed: 2026-12-02
produced-by: lz-change
---

## Intent

I should have possibility to create directories for saved requests and history should also have possibility to fetch requests by template/template directory.

## Boundary

**This change covers:**
- Creating directories (folders) for saved requests, and placing saved requests in them.
- Filtering History by template (saved request) and by template directory (folder).

**Explicitly not in this change:**
- Splitting folders and the History filter into separate changes: considered and declined by the author (2026-11-30). The folder filter depends on folders, so they ship together.
- Changes to how imported OpenAPI/WSDL templates are grouped, unless research shows "template directory" means those groupings. To be settled in research or framing.

## Notes

- History already filters by saved request (`savedRequestIds`, `src/shared/ipc-contract.ts:388`; facet `savedRequest`, `:414`). Research should establish what the template filter adds beyond it.
- "Template" may mean a saved request or an imported OpenAPI/WSDL template (`src/core/template-store.ts`). The intent does not say which.
- Outcome (2026-12-02): closed with lz-review verdict merge. Folders of one level for saved requests (ADR 0004), and a History Folder facet answered by each request's current folder. Four phases done; five `/code-review` passes; the last fixes (U3, U5, U6, U8) unreviewed by the author's choice (review F7). Not committed.
