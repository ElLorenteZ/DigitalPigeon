---
change_id: system-states
title: System states sweep — screens 03 and 11 as state notices; network errors show their record
produced-by: lz-archive
archived: 2026-12-10
change-opened: 2026-12-09
ticket: null
verdict: merge (lz-review, after the owed verification on main)
outcome: shipped
milestone: M3, slice 10 (roadmap.md)
branch: system-states (PR #30); system-states-close
raw: raw/
---

## 1. What was built

A shared `StateNotice` (icon, lead, explanation) carries screen 03 and 11's cards: `SystemNotice` above the response
(server unreachable, database down, not configured), `InFlightNotice` (wait time; the History claim once History lists
a call in flight), the not-recorded card, the import dialog's parse-error and import-failed cards, the empty search
result, the refused folder name. The curl and paged-body lines use the design's words. A network-error (ERR) response
shows its Recorded chip and a Request as sent disclosure. `progress.md` maps every card to its e2e scenario (M3 exit
criterion 2).

**Differs from the plan:** code review corrected three cards that claimed what might not be true (the History claim
before recording; "not in History" for a recorded send; "fix the file" for any import failure). The merge came before
the fixes' full suite and red runs, which were run on `main` the next day.

## 2. Why this approach

One component keeps every state card alike; each card sits where its state matters, not in the status bar.

## 3. What was rejected

- **Restyling the status bar into cards:** it is one line on every screen.
- **Toasts for system states:** the design draws them in place.
- **The design's not-recorded text** ("not in History", "the database went away"): the send record exists and the
  cause is not known; the card says what is true.

## 4. Surprises

- A card's wording can be wrong about the system: the review read `src/core/send.ts` and `src/server/ipc.ts` to show
  the send is recorded before the request goes out.
- A red run removed a sentence the assertion does not read, and passed; redone on the asserted text.

## 5. What still stands

- The History claim in `InFlightNotice` depends on History listing a call in flight.
- The folder-name explanation matches the server's "already exists" text (no error code).
- The review fixes had no second review pass.
