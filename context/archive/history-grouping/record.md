---
change_id: history-grouping
title: Group history by request path, optionally split by the authorization sent
produced-by: lz-archive
archived: 2026-11-30
change-opened: 2026-11-22
ticket: null
verdict: merge-with-fixes (F1 and F2 accepted unfixed at close)
outcome: shipped
milestone: none (author request after M1/M2)
branch: history-grouping @ af7a187, merged into main in 6cc8c9f with environment-aware-history
raw: raw/
---

## 1. What was built

History opens grouped by request by default, with "By request" and "By day" switches. A request is the method plus
the URL path; host, query and environment are not part of it. Each group shows its count over all of history (not
only the newest 200), shows its newest call, and expands to its calls. "Split by auth" breaks groups by the auth key,
and it also splits the workspace's "Responses to this request" strip and the call record's "Other responses". Both
choices are kept in `localStorage`.

- One key of each kind in `src/core/`, used by the store and the renderer:
  - `requestKeyOf` (method + path);
  - `authOf`: the exact `Authorization` value, otherwise the exact `Cookie` value, otherwise none. It replaced
    `authorizationOf`, and search's Auth facet uses it too.
- `listResponses` dropped its `$regex` and filters with `requestKeyOf`. New operation `pigeon:list-request-groups`
  groups in Node over all summaries.

**Differs from the plan:**
- The Split-by-auth toggle lives in the workspace strip only; the call record follows it and names the auth.
- `listResponses` reads only url and headers for the method, then lists at most 500 matches.
- e2e specs seed "by day" through `launchWithTestDatabase` (A4), so request mode, the default, is covered by
  `history-grouping.spec.ts` alone.
- **Not done:** the plan's "no CSP violation" expectation is unasserted in `history-grouping.spec.ts` and
  `responses.spec.ts` (review F1). The author's look at request mode against screen 01 is unrecorded (F2). Both
  were accepted at close on 2026-11-30. The layout follow-up for F2's two points (a small chevron, and the × beside
  the status code) landed later as `f391115`, outside this change.

## 2. Why this approach

The author needs earlier responses to the same request, to see how data and undocumented APIs changed. That means
groups over all of history, and only the store sees all of history. Grouping runs in Node over every summary, as
`searchCalls` does, and a group's count and its expanded rows come from the same key function over the same records.
That closes the gap `responses-strip` warned about between a `$regex` path match and the renderer's parsed path. A
single "Split by auth" setting gives "auth" one meaning on screen at a time.

## 3. What was rejected

- **Grouping the newest 200 History rows in the renderer.** A request last sent 201 calls ago gets no group or a
  short count. The author rejected it, as `responses-strip` did for the strip.
- **Storing `request.path` and an auth key on each send, with indexes and `$group`.** A schema change and a migration
  of insert-only records, for slowness nobody measured. Deferred to the roadmap's "Search performance".
- **A MongoDB aggregation deriving the path from `request.url`.** It would be a second implementation of the key, the
  disagreement this change removes. `history-search` rejected `$facet` for the same reason.
- **Keeping `listResponses`' `$regex` beside the new auth filter.** Counts and expanded rows could disagree on an
  encoded path: a group says 3 and opens to 2.
- **A "Split by auth" toggle per place.** Three settings for one idea, with the strip and History able to group the
  same calls differently.
- **Auth keyed by header name and value.** The author's rule picks one header per call, and an `Authorization` value
  equal to a `Cookie` value is not a realistic case. Accepted risk R4.
- **Out of scope:**
  - any diff or side-by-side of two calls (the author compares manually);
  - parsing cookies, naming tokens, or a cookie jar;
  - adding host, query or environment to the request key;
  - grouping search results;
  - paginating groups;
  - a Pencil design update (the design shows History by day only, and the author's instruction outranks it).

## 4. Surprises

- `main` was not the code base. Slices 7–12 lived on `land-slices-7-12` (PR #12), so the change had to branch from it.
- Path grouping already existed as the responses strip (slice 7), but not as a way to organise History.
- A T2.9 scenario could not fail, because Playwright's click scrolls its target into the middle of the view. It was
  rewritten to dispatch the click at the bottom edge. Later this became one of the two incidents behind the standing
  rule "Show each test red with the behaviour it protects removed".
- In an expanded group, every row's × appeared on hover of the group. The hover now applies to a row's own `li`
  only.
- A plan's "no CSP violation" expectation went unasserted, and a green run under the production CSP was taken as
  covering it (F1, logged in `lessons.md` 2026-11-23).

## 5. What still stands

- **Load-bearing:** `authOf` and `requestKeyOf` in `src/core/`. History groups, both strips, `listResponses`, search's
  Auth facet and the status filter's expanded groups all depend on them. A change to either changes every view at
  once.
- **Unasserted:** CSP violations in request mode and in the Split-by-auth strip (F1). The fix is two lines:
  `expectNoCspViolations(testApp.window)` in both specs.
- **Manual look outstanding:** request mode has never been recorded as compared against screen 01 (F2). `f391115`
  changed its layout since.
- **Accepted, performance:** `listRequestGroups` loads every summary in Node, 59 ms at 5 000 calls (A1). Look at the
  roadmap's "Search performance" if History slows down.
- **Unreadable records** are in no group and appear only in "By day" (A5).
- Request mode is the default, but every existing e2e spec runs by day (the seed in `launchWithTestDatabase`). A
  regression in request mode shows only in `history-grouping.spec.ts`.
