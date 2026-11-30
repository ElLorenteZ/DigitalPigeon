---
change_id: containerized-application
produced-by: lz-review
verdict: merge-with-fixes
created: 2026-11-30
updated: 2026-11-30
reviewed: merge-base ba9e379 (origin/main) + working tree, 16 files outside context/; 5 phases (0–4), all done; plan.md revision 2; second pass after the fixes for the first review and /code-review
delegated-to: /code-review (host reviewer, run 2026-11-30 on the working tree before the fixes below)
---

# Review: Run the app in a container with MongoDB settings from container variables, version 0.0.1-alfa

## Verdict

**merge-with-fixes**. One fix remains: test-strategy row T1.9 does not list the token coverage added after `/code-review` (F4). Every phase is `done` with command output, every divergence is recorded, and the three findings of the first pass are closed.

This review ran in the same session that planned, executed and fixed the change, so the reviewer had already judged the work it was reviewing. Weigh the scores accordingly.

## Scope of this review

This review covers **plan drift, project conventions, accepted lessons, and verification completeness**. It does **not** cover general code correctness: logic errors, edge cases, efficiency, idiom.

General correctness was reviewed separately by `/code-review` (9 findings). The author chose to fix findings 1–4. Findings 5–9 are recorded below with an `accept` disposition. `/code-review` ran before the fixes for findings 1–4, so those fixes were not reviewed by it. Their evidence is the phase 2 ledger section of the same date, which includes red runs.

## Scorecard

| Criterion | Score | Basis |
|---|---|---|
| Plan adherence | 4/5 | All 9 divergences are recorded in progress.md. One was a plan defect (the compose `:?` guard), resolved through plan.md revision 2 instead of being patched in place. The `/code-review` fixes added `e2e/support.ts`, outside phase 2's named paths, and recorded it as a decision. |
| Convention compliance | 4/5 | ADR 0003 supersedes 0002 by the schema's two-line edit. AGENTS.md and the two header comments (first-pass F2) cite ADR 0003. test-strategy T1.9 is not updated for the token character-set and e2e-environment coverage (F4). |
| Lessons compliance | 5/5 | The three standing rules at review time. "Show each test red with the behaviour it protects removed": recorded for phases 1 and 2, the 5 token character-set refusals, and the e2e environment fix (1 failed → 9 passed). "Probe undici" and "List what a spike did not try": no new request shape; `spike-container-network.md` lists what it did not try. (Corrected 2026-11-30: this row first scored 4/5 against the 2026-11-24 test-strategy entry, which was then an observation-log entry and not binding.) |
| Verification completeness | 5/5 | 5 of 5 phases `done`, each with command output. Phase 3's manual observation is recorded with the author's words ("wokrs well"), including the first attempt's 403 and the curl checks that explain it. The optional host `npm start` cross-check is recorded as not reported. |

## Drift from the plan

| Planned | Shipped | Recorded? | Classification |
|---|---|---|---|
| Phase 0 (ADR) before any code | Phase 1 executed before ADR 0003 | yes (phase 1) | decision |
| ADR 0003 amends the bind/token parts of 0002 | 0003 restates all of 0002 plus the amendments, and 0002 is superseded | yes (phase 0) | decision |
| `ServerOptions.host` | Also `PigeonServer.address`, so the bind can be asserted | yes (phase 2) | decision |
| `main.ts` behaviour covered by tests | Wiring checked by running the built server. The `DP_TOKEN` startup line is checked in phase 3 logs | yes (phase 2) | decision |
| `localhost` refusal via `curl -b dp.jar` | An extra command sends the cookie explicitly, because the jar is scoped to `127.0.0.1` | yes (phase 3) | decision |
| `DP_TOKEN: ${DP_TOKEN:?…}` | `${DP_TOKEN:-}`. Mongo-only instructions now say `docker compose up -d mongo` | yes (phase 3 blocked → plan.md revision 2) | defect, resolved |
| A `DP_TOKEN` in `.env` (not a listed step) | Generated into the untracked `.env` with `openssl rand -hex 32` | yes (phase 3) | decision |
| infrastructure.md Decision/Distribution rows | Also frontmatter `updated:`/`platform:`, and a README description line | yes (phase 4) | decision |
| `DP_TOKEN` of 32+ characters; e2e unchanged | `DP_TOKEN` restricted to `A-Z a-z 0-9 _ -`, checked before the Mongo connection starts; Chrome-failure hint names the token; `e2e/support.ts` clears the container variables | yes (phase 2, last section) | decision |

The diff-vs-plan script reports phases 0, 2 and 3 as `in-progress`. It reads each phase's first ledger section, and the last section is authoritative. The last sections of all five read `done`. It reports `Dockerfile` and `.dockerignore` as unnamed, and both are named in plan.md phase 3 Changes. The `dist/` and `.git` entries are plan references, not targets. None of these is drift.

## Findings

### F1 — Phase 3's manual observation has not been run (first pass)

- **Severity:** major
- **Where:** progress.md Phase 3
- **Category:** verification
- **Finding:** The author ran it against the rebuilt container: login, a GET, and the call in History. It is recorded in progress.md (Phase 3, last section).
- **Disposition:** fix now, **closed**
- **Because:** verified 2026-11-30.

### F2 — Two header comments described the superseded bind and token behaviour (first pass)

- **Severity:** minor
- **Where:** `src/server/http.ts:1-5`, `src/server/main.ts:1-4`
- **Category:** convention
- **Finding:** Both now cite ADR 0003 and describe `DP_BIND_HOST` and `DP_TOKEN` (progress.md Phase 2).
- **Disposition:** fix now, **closed**
- **Because:** verified by grep, lint and typecheck.

### F3 — General correctness had not been reviewed (first pass)

- **Severity:** major
- **Where:** the whole diff
- **Category:** verification
- **Finding:** `/code-review` ran. Findings 1–4 are fixed with red-then-green evidence. Findings 5–9 are F5 below.
- **Disposition:** fix now, **closed**
- **Because:** the host review ran and each finding has a disposition.

### F4 — test-strategy T1.9 does not list the second round of token coverage

- **Severity:** minor
- **Where:** `context/foundation/test-strategy.md:39` (T1.9 coverage cell: "a fixed token from `DP_TOKEN` (32+ characters, never printed)")
- **Category:** convention
- **Finding:** `src/server/token.test.ts` now also refuses a `DP_TOKEN` outside `A-Z a-z 0-9 _ -`. Five cases are shown red. `e2e/support.ts` clears `DP_TOKEN`, `DP_BIND_HOST` and `DP_MONGO_*` for the server it starts. The row names neither. The same gap is recorded in the observation log (2026-11-24, T2.3); lz-lessons promoted it to a standing rule on 2026-11-30 with this finding as the second incident.
- **Disposition:** fix now
- **Because:** a one-line edit, and the next change touching the token reads this row to decide what is already covered.

### F5 — `/code-review` findings 5–9 not applied

- **Severity:** minor
- **Where:**
  - `src/core/db-config.ts:45`
  - `Dockerfile:17`
  - `docker-compose.yml:29`
  - `src/server/http.ts:208`
  - `src/server/http.ts:54`
- **Category:** correctness (delegated)
- **Finding:**
  - 5: `DP_MONGO_HOST` is not validated.
  - 6: UI packages are in the runtime image.
  - 7: the equal-port rule is enforced only by a comment.
  - 8: the container's bridge-network address reaches the server, and only the token is checked there. ADR 0003's "reachable only through 127.0.0.1" overstates this.
  - 9: `PigeonServer.address` is read only by tests.
- **Disposition:** accept
- **Because:** the author chose "fix 1-4" (2026-11-30). Finding 8's exposure is limited to processes on this machine, against a 64-character token. Finding 8 is the one to revisit if ADR 0003 is ever cited as a guarantee for the container.

## Lessons candidates

- **Compose interpolates `${VAR:?}` for every service and every command, profiles included (Compose 2.39.2).** A guard added for one service stopped Mongo-only commands. First occurrence.
- **A planned verification command that could not fail.** `curl -b <jar>` against `localhost` never sends a cookie stored for `127.0.0.1`. This may belong to the same class as "Show each test red with the behaviour it protects removed", applied to verification commands in plans.
- **A secret accepted by length alone, then carried in a URL and a cookie.** `DP_TOKEN` passed the 32-character check while containing characters that `?token=` and Set-Cookie alter. First occurrence.

## For the archive record

- The container cannot reach the host's `127.0.0.1`/`localhost` on Docker Desktop's default configuration (`spike-container-network.md`). Host `npm start` stays the path for local targets. Docker host networking was never tried enabled.
- The `Host`/`Origin` checks stay pinned to `127.0.0.1:<port>` whatever the bind address. The guard test was shown red with them built from the bind address. Host port and container port must be equal.
- `DP_TOKEN` is optional in compose (`${DP_TOKEN:-}`) because `:?` guards break every compose command. Without it, the container logs a random-token URL. With it, the token must be 32+ characters of `A-Z a-z 0-9 _ -` (`openssl rand -hex 32`).
- The first Chrome login returned 403 because the opened address lacked the token value. The server answered as designed (curl: 303 with the token, 403 without it or on `localhost`).
