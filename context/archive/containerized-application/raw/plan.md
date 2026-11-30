---
change_id: containerized-application
status: draft
produced-by: lz-plan
created: 2026-11-30
updated: 2026-11-30
inputs: [change.md, frame.md, research.md, spike-container-network.md]
revised: 2026-11-30 — lz-plan-review (accept) findings applied to phases 2 and 4. No phase renumbered.
revised: 2026-11-30 — phase 3 defect drift (progress.md): the `DP_TOKEN:?` guard broke every compose command when DP_TOKEN is unset. The guard becomes `${DP_TOKEN:-}`. Plain `docker compose up -d` keeps starting Mongo and the app (author's choice), so Mongo-only instructions become `docker compose up -d mongo` (phase 4). Phases 0–2 unaffected. Phase 3's recorded scripted checks still stand.
---

# Plan: Run the app in a container with MongoDB settings from container variables, version 0.0.1-alfa

## Approach

Add an `app` service to the existing `docker-compose.yml`. Its image, `digital-pigeon:0.0.1-alfa`, is built locally from a multi-stage `Dockerfile`: a build stage runs `npm ci` and `npm run build`, and a runtime stage on the same pinned Node image holds `dist/` and production `node_modules` only (`research.md` Q3: the server bundle keeps `mongodb`, `undici`, `fast-xml-parser` and `zod` external). `docker compose up -d` then starts Mongo and the app with no Node on the host. That covers the three goals the author chose in `frame.md`: no Node on the machine, one command, a versioned image.

The code changes are small and keep the host path's defaults. Each new variable is optional, and when it is unset `npm start`, `npm run dev`, the integration tests and e2e behave as today:

- `DP_MONGO_HOST` and `DP_MONGO_PORT` replace the constants at `src/core/db-config.ts:24-25` for both config sources.
- `DP_BIND_HOST` replaces the literal `'127.0.0.1'` in `server.listen` (`src/server/http.ts:199`).
- `DP_TOKEN`, when set, replaces the per-launch random token (`src/server/main.ts:94`).

The compose service sets `DP_BIND_HOST=0.0.0.0` inside the container and publishes `127.0.0.1:4380:4380`, the pattern the spike showed working. It reads `DP_TOKEN` and the Mongo credentials from the untracked `.env`, so the author's bookmark `http://127.0.0.1:4380/?token=<DP_TOKEN>` survives restarts. The `Host`, `Origin` and cookie checks in `src/server/http.ts:102-103,155-181` are not changed.

The property that makes this the right shape is that **the security checks and the sending path stay byte-for-byte the same**. The container changes only where configuration comes from and which interface the process listens on inside the container. Targets on the author's machine stay on host `npm start`, by the author's choice. Nothing in the container rewrites a URL, so T1.3 (record equals wire) is untouched.

## Alternatives rejected

| Alternative | Why it lost |
|---|---|
| Rewrite `127.0.0.1`/`localhost` targets to `host.docker.internal` on send inside the container | The record would show a URL and `Host` the wire did not carry, which breaks T1.3 and the exact-bytes premise of ADR 0002. Offered to the author and declined in favour of host `npm start` for local targets. |
| Docker host networking (`network_mode: host`) | Under the default Docker Desktop configuration, the spike showed neither direction works: no outbound route to Mac `127.0.0.1`, and no inbound route to a `127.0.0.1` bind (`spike-container-network.md`). Re-spiking with the setting enabled was offered and not chosen. |
| Token generated once by the container and kept in a volume | Needs a new persisted file and a one-time copy from `docker compose logs`, for the same protection as a token in `.env`. The author chose `.env`. |
| No token in the container (Host/Origin checks only) | Any local program could read stored credentials or send in the author's name. That would undo T1.9's token half. Declined. |
| A required `${DP_TOKEN:?…}` guard in compose | Compose 2.39.2 interpolates the whole file for every command, so a `.env` without `DP_TOKEN` stopped `docker compose up -d mongo`, `exec mongo` and `ps` too (progress.md, phase 3 defect). With `${DP_TOKEN:-}`, a missing token falls back to a random one, printed in `docker compose logs`, as on the host (ADR 0003: random unless `DP_TOKEN` is set). |
| The `app` service behind a compose profile, so plain `up -d` starts only Mongo | A profile alone does not fix the defect: Compose 2.39.2 still interpolates a profiled-off service's `:?` guard (checked on a copy of the compose file). Offered together with `${DP_TOKEN:-}` and declined: the author wants `docker compose up -d` to start Mongo and the app. |
| A `DP_MONGO_URI` connection-string variable instead of host and port | Duplicates the credentials already in `MONGO_ROOT_USER`/`MONGO_ROOT_PASSWORD`, which compose also passes to `mongo`. Two sources for one password can disagree. `mongoUri()` (`db-config.ts:94-99`) stays the single place the URI is built. |
| Publish the image to a registry | Out of the change boundary: $0, local only (`change.md`). |

## Out of scope

- Sending to targets on the Mac's loopback from the container. The author uses host `npm start` for those. The README says so, and the app does not detect or warn about such URLs.
- A container path for e2e or integration tests. Both keep spawning or connecting on the host (`e2e/support.ts:94`, `test-support/mongo-global-setup.ts:43`). Container behaviour is checked by the phase 3 commands, not by a test suite.
- Showing the app version in the UI or in a health endpoint. The version lives in `package.json`, `package-lock.json` and the image tag.
- Fixing the `docker-compose.yml:7` backup comment that relies on host-shell `.env` values (`context/archive/test-harness/record.md:65-67`). It is a known defect next to the edited lines and is left for a separate fix.
- The `config.json` fallback path shown inside the container when the env vars are missing (`research.md`, "What the code does not say"). Compose's `:?` guards stop the container from starting without them, so the message does not appear in this setup.
- Docker host networking, VPN-only targets, Windows and Linux Docker Engine (spike "Not tried").

## Assumptions

| # | Assumption | If wrong | Load-bearing? |
|---|---|---|---|
| A1 | A server bound to `0.0.0.0` in a bridge container, published `127.0.0.1:<p>:<p>`, is reachable from Mac Chrome with `Host: 127.0.0.1:<p>` | Every request is refused by `http.ts:155`, so phase 3 stalls | yes. Verified by the spike: `127.0.0.1:47003`, `Host` arrived unchanged |
| A2 | The container reaches `mongo` by service name on the compose default network, port 27017, `authSource=admin` | No connection, and the status shows down. Phase 3 stalls | yes. Unverified, but standard compose DNS. Phase 3's first check settles it, so no spike |
| A3 | `node:22.22.2-alpine` matches the Node version AGENTS.md verified (v22.22.2) | Runtime differs from the tested host | no. Tag existence was checked with `docker manifest inspect`. Build and status checks run on it |
| A4 | Production dependencies plus `dist/` run `dist/server/main.mjs` without dev dependencies | The import of `vite` is dynamic and reached only with `DP_DEV=1` (`main.ts:62`, `:92`). If another dev dependency is imported statically, the container crashes on start | yes. Verified by reading the bundle's imports (`research.md` Q3). Phase 3 start confirms it |
| A5 | Publishing port 4380 to `127.0.0.1` only keeps the server unreachable from other machines | The server is exposed on the network with stored credentials | yes. Same mechanism as Mongo's `127.0.0.1:27017` (`docker-compose.yml:13`), already accepted in `infrastructure.md`. Phase 3 checks it with `docker compose port` |
| A6 | `0.0.1-alfa` is accepted by npm as a version | `npm ci` or `npm version` refuses it | no. It is valid semver prerelease syntax (`research.md` Q4) |

No load-bearing assumption is unverified except A2, which the first command of phase 3 settles.

## Phases

| # | Goal | Touches | Executor | Verified by |
|---|---|---|---|---|
| 0 | The superseding decision is recorded before code relies on it | `context/foundation/decisions/0003-*.md`, `AGENTS.md` | lz-adr, then lz-build | ADR 0003 accepted. The AGENTS.md non-negotiable names `DP_BIND_HOST` and `DP_TOKEN` |
| 1 | Mongo host and port come from `DP_MONGO_HOST`/`DP_MONGO_PORT`, with today's defaults | `src/core/db-config.ts`, `src/core/db-config.test.ts`, `src/server/main.ts:9` | lz-tdd | `npx vitest run --project unit src/core/db-config.test.ts` |
| 2 | The server can listen on a configured interface and use a fixed token, with the checks unchanged | `src/server/http.ts`, `src/server/main.ts`, `src/server/http.int.test.ts`, a new pure token-resolution unit and its test, `context/foundation/test-strategy.md` (T1.9 row) | lz-tdd | `npm run test:unit`, `npx vitest run --project integration src/server/http.int.test.ts` |
| 3 | `docker compose up -d --build` runs app `0.0.1-alfa` and Mongo, the bookmark URL logs in, and the database status is `up` | `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `package.json`, `package-lock.json` | lz-build | The command sequence under Phase 3 |
| 4 | The documentation matches what runs | `context/foundation/infrastructure.md`, `README.md`, `AGENTS.md` Checks table, `test-support/mongo-global-setup.ts:53` (message text) | lz-build | `npm run lint`. The Checks table "Run (container)" row is executed as written |

### Phase 0 — the superseding decision is recorded

**Changes:** Run `/lz-adr` for ADR 0003, which supersedes the binding and token parts of ADR 0002. The ADR records three points:

- Inside a container the server binds `DP_BIND_HOST=0.0.0.0`, and locality is enforced by publishing to `127.0.0.1` only, with the same port on both sides.
- `DP_TOKEN` from `.env` may replace the per-launch token so a bookmark survives restarts.
- Host `npm start` keeps `127.0.0.1` and a random token when both variables are unset.

Then update AGENTS.md's third non-negotiable to match. The rest of ADR 0002 (exact bytes, data local, Host/Origin/cookie checks) stands.

**Verification:**

```
$ ls context/foundation/decisions/0003-*.md && grep -n "DP_BIND_HOST\|DP_TOKEN" AGENTS.md
expected: the ADR file exists with status accepted; AGENTS.md names both variables in the non-negotiable
```

**Done when:** ADR 0003 is accepted, and AGENTS.md no longer says the server binds to `127.0.0.1` with no exception.

**Executor:** lz-adr writes the decision. lz-build applies the AGENTS.md edit, because it is documentation, not behaviour.

### Phase 1 — Mongo host and port from the environment

**Changes:**

- `src/core/db-config.ts:24-25`: the constants become defaults. `resolveDbConfig` reads `env.DP_MONGO_HOST` (non-empty string) and `env.DP_MONGO_PORT` (integer 1–65535) and applies them to both the env source (`:46-57`) and the file source (`:80-91`), as `DP_MONGO_DB` already does (`:42-43`).
- An invalid `DP_MONGO_PORT` resolves to `not-configured` with `reason: 'invalid'` and a detail naming the variable, so the status indicator says what is wrong instead of connecting to a wrong port.
- `src/core/db-config.test.ts`: cases for defaults unchanged, host and port overriding each source, and an invalid port. The existing tests at `:24-25`, `:122-125` stay green.
- `src/server/main.ts:9`: the environment comment lists the two variables.

**Verification:**

```
$ npx vitest run --project unit src/core/db-config.test.ts
expected: all pass, including new cases; each new case shown red first with the override removed (standing rule "Show each test red")
$ npm run typecheck && npm run test:integration
expected: pass unchanged; the host path still connects to 127.0.0.1:27017
```

**Done when:** With neither variable set, `resolveDbConfig` returns `127.0.0.1:27017` for both sources. With them set, it returns the given host and port. An invalid port is reported as not configured.

**Executor:** lz-tdd. Pure function of `env`, already unit-tested, and specifiable before writing.

### Phase 2 — configurable bind interface and fixed token, with the checks unchanged

**Changes:**

- `src/server/http.ts`: `ServerOptions` gains `host?: string`, default `'127.0.0.1'`. `server.listen(options.port, options.host ?? '127.0.0.1', …)` at `:199`. `ownOrigin` (`:103`) and the `Host` check (`:155`) keep `127.0.0.1:${port}`. The browser address stays `127.0.0.1` whatever the bind address is.
- A pure function, for example `resolveToken(env, random)`, in `src/server/`:
  - It returns `env.DP_TOKEN` when set.
  - It returns the random token when `DP_TOKEN` is unset or empty.
  - It refuses a `DP_TOKEN` shorter than 32 characters with an error message that names the variable. The 32-character floor is this plan's choice, to keep the "long random password" the author agreed to from shrinking to a guessable one. Review may change the number.
- `src/server/main.ts`:
  - It passes `host: process.env.DP_BIND_HOST` and uses `resolveToken`.
  - When `DP_TOKEN` is set, the startup line prints `DigitalPigeon listening: http://127.0.0.1:<port>/ (token from DP_TOKEN)` without the secret, so the token is not copied into `docker compose logs`.
  - When it is unset, the line is unchanged, because e2e parses it (`e2e/support.ts:146`).
  - `openInChrome` (`main.ts:122`) always opens the token URL, `http://127.0.0.1:<port>/?token=<token>`, whichever source the token came from. Only the printed line leaves out a token taken from `DP_TOKEN`. Opening the bare URL would land on a 403 page. In the container `DP_OPEN_BROWSER=0`, so nothing opens.
  - The environment comment (`:5-9`) lists `DP_BIND_HOST` and `DP_TOKEN`.
- `src/server/http.int.test.ts`: run the existing refusal table (`:483-486` and neighbours) once more against a server created with `host: '0.0.0.0'`, connecting through `127.0.0.1`. Every refusal answers 403 with nothing sent, and a correct cookie and Origin succeed. This keeps T1.9 covered for the container's configuration.
  - The mechanism these cases add is "`Host` and `Origin` stay `127.0.0.1:<port>` whatever the bind address". Each refusal is already shown red by the `127.0.0.1` cases. The red run for this phase (standing rule "Show each test red with the behaviour it protects removed") builds `ownOrigin` and the `Host` comparison (`http.ts:103`, `:155`) from `options.host`. Under that change the positive case (correct cookie and Origin give 200) must fail, and `progress.md` records that run.
- `context/foundation/test-strategy.md`: the T1.9 row's coverage names the `0.0.0.0`-bound cases and the fixed-token path (lesson 2026-11-24, rows not updated after coverage was added).

**Verification:**

```
$ npm run test:unit
expected: resolveToken cases pass (set, unset, empty, too short); each shown red first with its branch removed
$ npx vitest run --project integration src/server/http.int.test.ts
expected: existing cases and the 0.0.0.0-bound refusal cases pass
$ npm run typecheck && npm run lint && npm run test:e2e
expected: pass; e2e unchanged because DP_TOKEN and DP_BIND_HOST are unset
$ grep -n "0.0.0.0" context/foundation/test-strategy.md
expected: the T1.9 row names the 0.0.0.0-bound cases
```

**Done when:** With both variables unset, the server binds `127.0.0.1` and prints the token URL as today. With them set, it binds the given interface, accepts the fixed token, and refuses everything T1.9 lists. Chrome opens the token URL in both cases when `DP_OPEN_BROWSER` is not `0`. `progress.md` holds the red run with `ownOrigin` built from the bind address. The T1.9 row is updated.

**Executor:** lz-tdd for `resolveToken` and the bound-server refusal cases. T1.9 is Tier 1 integration (`test-strategy.md`), and the refusals are specifiable before the code.

### Phase 3 — the container runs, logs in by bookmark, and reaches Mongo

**Changes:**

- `package.json:4` and `package-lock.json:3,9` become `0.0.1-alfa`, set with `npm version 0.0.1-alfa --no-git-tag-version` so both files change together.
- `Dockerfile`, multi-stage on `node:22.22.2-alpine`:
  - The build stage copies `package*.json` and runs `npm ci`, then copies the sources and runs `npm run build`.
  - The runtime stage runs `npm ci --omit=dev` and copies `dist/` (keeping `dist/server` and `dist/ui` as siblings, `main.ts:116`).
  - It runs as the image's non-root `node` user, sets `ENV DP_OPEN_BROWSER=0 DP_BIND_HOST=0.0.0.0 DP_PORT=4380`, and starts with `CMD ["node", "dist/server/main.mjs"]`. The exec form lets SIGTERM reach the handler at `main.ts:131`.
- `.dockerignore` lists `node_modules`, `dist`, `out`, `.env`, `.env.*`, `context`, `test-results`, `playwright-report` and `.git`. Excluding `.env` keeps the secrets out of the image layers.
- `docker-compose.yml` gains an `app` service:
  - `build: .` and `image: digital-pigeon:0.0.1-alfa`.
  - `ports: ['127.0.0.1:4380:4380']`.
  - `environment` holds `DP_MONGO_HOST: mongo` and `DP_MONGO_PORT: '27017'`, plus `MONGO_ROOT_USER` and `MONGO_ROOT_PASSWORD` with `:?` guards, as the mongo service has (`docker-compose.yml:15-16`). Both services already need those, so the guard adds no new requirement. `DP_TOKEN` is `${DP_TOKEN:-}`, with no guard: unset or empty gives a random token (`resolveToken`), printed in the logs (revision 2).
  - `depends_on: [mongo]` and `restart: unless-stopped`.
  - The header comment states that host port and container port must match (`research.md`, "What the code does not say").
- `.env.example` gains `DP_TOKEN=` with a comment to fill it with at least 32 random characters, for example from `openssl rand -hex 32`.

**Verification:** Commands run in the host shell. The host shell does not load `.env` (lessons, 2026-11-02), so it is sourced first. Stop host `npm start` before running these, or the port is in use.

```
$ docker compose up -d --build && sleep 5 && docker compose ps
expected: mongo and app both running; app image digital-pigeon:0.0.1-alfa
$ docker compose port app 4380
expected: 127.0.0.1:4380   (A5: not 0.0.0.0)
$ docker compose logs app | grep "DigitalPigeon listening"
expected: http://127.0.0.1:4380/ (token from DP_TOKEN) — no token value in the line
$ set -a; . ./.env; set +a
$ curl -s -o /dev/null -w '%{http_code}\n' -c /tmp/dp.jar "http://127.0.0.1:4380/?token=$DP_TOKEN"
expected: 303
$ curl -s -b /tmp/dp.jar -X POST -H 'Origin: http://127.0.0.1:4380' http://127.0.0.1:4380/api/db-status
expected: JSON containing "status":"up" and "database":"digital_pigeon"   (settles A2)
$ curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Origin: http://127.0.0.1:4380' http://127.0.0.1:4380/api/db-status
expected: 403   (no cookie; token check active in the container)
$ curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/dp.jar http://localhost:4380/
expected: 403   (Host check active)
$ docker compose restart app && sleep 3 && curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:4380/?token=$DP_TOKEN"
expected: 303   (bookmark survives a restart)
$ docker compose exec app node -e "console.log(require('./package.json').version)"
expected: 0.0.1-alfa
$ docker compose --env-file <.env without the DP_TOKEN line> config --services
expected: mongo and app, no interpolation error   (revision 2: compose works without DP_TOKEN)
$ docker compose --env-file <.env without the DP_TOKEN line> up -d app && docker compose logs app | grep "DigitalPigeon listening"
expected: http://127.0.0.1:4380/?token=<64 hex>   (random fallback); then `docker compose up -d app` with the real .env restores DP_TOKEN
```

Then one manual observation: open the bookmark in Chrome, send a GET to a public URL, and see the call in History with the same URL. Mark the change as not done if any history created before the container does not appear. The container must use the same `digital_pigeon` database in the same volume.

**Done when:** Every command above gives its expected output. History written by host `npm start` is visible through the container, and the reverse.

**Executor:** lz-build. Configuration and wiring, verified by running the stack. No unit of behaviour here is testable in isolation.

### Phase 4 — documentation matches what runs

**Changes:**

- `context/foundation/infrastructure.md`: the Decision and Distribution rows gain the container as the daily path and host `npm start` as the path for local targets. The risk register's "App server reachable from other machines" row names the `127.0.0.1` publish as its mitigation inside a container.
- `README.md` gets a short "Run" section covering:
  - `cp .env.example .env`, fill in the passwords and the token, then `docker compose up -d` (Mongo and the app), and bookmark `http://127.0.0.1:4380/?token=<DP_TOKEN>`. Without `DP_TOKEN` the app still starts, and the login URL with a random token is in `docker compose logs app`;
  - for host development and tests, `docker compose up -d mongo` starts only the database;
  - use `npm start` on the host for APIs on this machine's `127.0.0.1`/`localhost`, because the container cannot reach them;
  - `DP_PORT=4381 npm start` runs alongside the container. `restart: unless-stopped` holds `127.0.0.1:4380` after every Docker start, so plain `npm start` fails with "Port 4380 is in use" (`main.ts:136-139`) until `docker compose stop app`. The per-port cookie (`http.ts:102`) keeps the two sessions apart.
- `AGENTS.md` Checks table gets a "Run (container)" row with `docker compose up -d --build`. The "Database" row's command becomes `docker compose up -d mongo`, and the Integration and E2e notes say `docker compose up -d mongo`. Plain `up -d` now also starts the app, which holds port 4380 (revision 2).
- `test-support/mongo-global-setup.ts:53`: the "Start it with `docker compose up -d`" hint becomes `docker compose up -d mongo`. It is message text only.

**Verification:**

```
$ npm run lint && npm run typecheck
expected: pass (oxfmt checks Markdown)
$ docker compose up -d --build
expected: the AGENTS.md row runs as written and the app answers at the bookmark
$ grep -rn "docker compose up -d\b" AGENTS.md README.md test-support/ | grep -v "mongo\|--build"
expected: no line telling a reader to start everything only to get the database
```

**Done when:** A reader following only README.md gets a running container and knows when to use `npm start` instead.

**Executor:** lz-build.

## Risks

| Risk | Likelihood | Impact | Mitigation in the plan |
|---|---|---|---|
| The author sends to a `127.0.0.1` target from the container and gets a refused connection, or a hit on the container, recorded as a normal call | Medium | A misleading failed call in history | README states the rule (phase 4). No code detection, by the author's choice |
| `DP_TOKEN` leaks through `docker compose logs` or the image | Low | Anyone with the token and local access can read history | The secret is not printed when set (phase 2). `.env` is in `.dockerignore`. The token is passed only at runtime (phase 3) |
| Host `npm start` and the container both try port 4380 | High in daily use, higher since plain `docker compose up -d` also starts the app (revision 2) | The second one fails with "Port 4380 is in use" (`main.ts:136-139`) | That message already exists. README gives `DP_PORT=4381 npm start` for running both. AGENTS.md and the test-setup hint say `docker compose up -d mongo` for the database alone (phase 4) |
| `DP_TOKEN` missing, so the app runs with a random token whose URL is in the logs | Medium (older `.env`) | The bookmark fails with 403; the token is visible to anyone who can read `docker compose logs` | Same exposure as host `npm start` today. README says where the URL is. `.env.example` lists `DP_TOKEN` |
| The `0.0.0.0` bind is copied to the host path | Low | The host server is exposed on the LAN | `DP_BIND_HOST` defaults to `127.0.0.1`, is set only in the Dockerfile and compose, and ADR 0003 and AGENTS.md name it |
| `npm ci` in the build stage needs the network and is slow | Medium | Slow first build | Accepted. Layer order caches `npm ci` until `package*.json` changes |

## For the reviewer

- **The weakest link is phase 2's Host check under `0.0.0.0`.** The plan keeps `Host` pinned to `127.0.0.1:${port}`. That is correct only while the browser uses `127.0.0.1` and the published port equals the container port. Plan review judged that Docker Desktop port publishing, a TCP-level proxy, does not rewrite `Host` on `POST` either. Phase 3's curl commands are still the first real check.
- **The 32-character `DP_TOKEN` floor is a plan decision**, not an author requirement. Reject it if it is unwanted.
- **Phase 0 runs before any code.** An ADR written after the code tends to describe the code instead of deciding.
- **No automated test exercises the container.** The judgment is that the phase 3 commands, plus the 0.0.0.0-bound integration cases, cover the risk without a container test harness. Push back if that is too thin for a Tier 1 boundary (T1.9).

## References

- `src/core/db-config.ts:24-25`, `:42-57`, `:94-99`: host and port constants, env precedence, URI builder.
- `src/server/http.ts:102-103`, `:155-181`, `:199`: cookie name, Origin, Host check, token exchange, bind.
- `src/server/main.ts:94`, `:119-122`, `:130-131`: token, startup line, signal handling.
- `e2e/support.ts:94-95`, `:146`: e2e spawns the host server and parses the startup line.
- `spike-container-network.md`: no route to Mac loopback from a container; bridge with a `127.0.0.1` publish preserves `Host`.
- `frame.md`: goals, "Common, same URLs", "Stable bookmark", "Keep both".
- `context/foundation/decisions/0002-the-app-is-a-local-web-app-served-from-127-0-0-1.md`: superseded in part by phase 0.
- `context/archive/send-and-record/record.md:67`: app-managed container lifecycle rejected; compose-managed is not that.
- `context/foundation/lessons.md`: "Show each test red with the behaviour it protects removed"; 2026-11-02 host shell does not load `.env`.
