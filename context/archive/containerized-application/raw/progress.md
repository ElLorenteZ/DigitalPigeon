---
change_id: containerized-application
produced-by: lz-build
plan: plan.md
updated: 2026-11-30
---

# Progress: Run the app in a container with MongoDB settings from container variables, version 0.0.1-alfa

## Phase 0 — The superseding decision is recorded before code relies on it

- **Executor:** lz-tdd → routed to lz-adr, then lz-build
- **Status:** in-progress
- **Started:** 2026-11-30
- **Finished:** —

**Routed:** the phase records a decision (ADR 0003) and edits AGENTS.md. Neither has behaviour a test can specify. Run `/lz-adr` for ADR 0003, then `/lz-build containerized-application` for the AGENTS.md edit. Phase 2 waits for ADR 0003, because it implements the bind and token rules that ADR decides.

## Phase 1 — Mongo host and port come from `DP_MONGO_HOST`/`DP_MONGO_PORT`, with today's defaults

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `src/core/db-config.test.ts`: three new tests, the last a `test.each` over six inputs.
  - Host and port default to `127.0.0.1:27017` from either source. Empty strings count as unset.
  - `DP_MONGO_HOST`/`DP_MONGO_PORT` override host and port from the env source and from the file source.
  - `DP_MONGO_PORT` of `abc`, `0`, `65536`, `27017x`, `1.5` or `-1` resolves to `not-configured`, `reason: 'invalid'`, with a detail naming `DP_MONGO_PORT`.
- `src/core/db-config.ts`: `host` is `env.DP_MONGO_HOST || HOST`. `port` is `PORT` unless `DP_MONGO_PORT` is set. A set value must be all digits in 1–65535, otherwise the result is `not-configured`/`invalid` with the detail `DP_MONGO_PORT must be a whole number from 1 to 65535, not "<value>"`. Both sources use `host`/`port`. The header comment names both variables.
- `src/server/main.ts:10`: the environment comment lists `DP_MONGO_HOST` and `DP_MONGO_PORT`.

**Verification**

Red, before any change to `db-config.ts`:

```
$ npx vitest run --project unit src/core/db-config.test.ts
     × DP_MONGO_HOST and DP_MONGO_PORT override host and port from either source
     × DP_MONGO_PORT="abc" is not-configured, naming the variable   (and "0", "65536", "27017x", "1.5", "-1")
AssertionError: expected { kind: 'configured', …(2) } to match object { source: 'env', config: { …(2) } }
AssertionError: expected { kind: 'configured', …(2) } to match object { kind: 'not-configured', …(1) }
      Tests  7 failed | 10 passed (17)
```

The failures are assertion failures against the old constants, not import or setup errors. The defaults test passed at this point: it guards behaviour that existed before the change.

Mutation runs for the assertions the first red did not reach (standing rule "Show each test red with the behaviour it protects removed"):

```
# A: file source ignores the overrides (host: HOST, port: PORT restored in the file branch)
     × DP_MONGO_HOST and DP_MONGO_PORT override host and port from either source
AssertionError: expected { kind: 'configured', …(2) } to match object { source: 'file', config: { …(2) } }
      Tests  1 failed | 16 passed (17)
# B: default host changed to 'localhost'
     × uses the environment when both credentials are set, ignoring the file
     × host and port default to 127.0.0.1:27017 from either source
      Tests  2 failed | 15 passed (17)
# restored
      Tests  17 passed (17)
```

Green, with the plan's commands:

```
$ npx vitest run --project unit src/core/db-config.test.ts
 Test Files  1 passed (1)
      Tests  17 passed (17)
$ npm run typecheck
(tsc --noEmit, no output)
$ npm run lint
All matched files use the correct format.
$ npm run test:unit
 Test Files  16 passed (16)
      Tests  427 passed (427)
$ npm run test:integration          (docker compose: mongo running)
 Test Files  16 passed (16)
      Tests  404 passed (404)
```

PASS: with neither variable set, both sources resolve to `127.0.0.1:27017`, and integration still connects there. With them set, both sources take the given host and port. An invalid port is reported as not configured, naming the variable.

**Drift:** decision — the plan ordered phase 0 (ADR 0003) before any code → phase 1 was executed first, because phase 1 changes only the MongoDB address, which ADR 0003 does not decide. Phase 2, which implements ADR 0003's bind and token rules, has not started and waits for the ADR.

## Phase 0 — The superseding decision is recorded before code relies on it

- **Executor:** lz-adr, then lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `context/foundation/decisions/0003-the-app-is-reachable-only-through-127-0-0-1-on-the-host-or-in-a-container.md`: new, `status: accepted`, `supersedes: 0002` (written by lz-adr). It restates the whole of 0002's decision with the container amendments, because a superseded ADR is no longer binding.
- `context/foundation/decisions/0002-the-app-is-a-local-web-app-served-from-127-0-0-1.md`: `status: superseded`, `superseded-by: 0003`. No other line changed.
- `AGENTS.md:3-6`: the intro cites ADR 0003 and says the server runs on the host or in a container, reachable only through `127.0.0.1`.
- `AGENTS.md:16-21`: the third non-negotiable now says the following.
  - On the host the server binds `127.0.0.1` only. In a container it binds `DP_BIND_HOST` (`0.0.0.0`), published only as `127.0.0.1:<port>:<port>`.
  - `DP_BIND_HOST` is set only by the Dockerfile and the compose file.
  - The token is random unless `DP_TOKEN` is set, and a `DP_TOKEN` value is never printed.
  - The browser address is always `127.0.0.1:<port>`. The Host/cookie/Origin text that follows is unchanged.

**Verification**

```
$ ls context/foundation/decisions/0003-*.md && grep -n "DP_BIND_HOST\|DP_TOKEN" AGENTS.md
context/foundation/decisions/0003-the-app-is-reachable-only-through-127-0-0-1-on-the-host-or-in-a-container.md
18:  `127.0.0.1` only. In a container it binds `DP_BIND_HOST` (`0.0.0.0`) and is published only as
19:  `127.0.0.1:<port>:<port>` (same port on both sides); `DP_BIND_HOST` is set only by the Dockerfile and compose file.
20:  The token is random per launch unless `DP_TOKEN` is set (the container, from `.env`); a `DP_TOKEN` value is never
$ grep -n "status:" context/foundation/decisions/0003-*.md
4:status: accepted
$ grep -n "0002" AGENTS.md
(no output)
$ npm run lint
All matched files use the correct format.
```

PASS: ADR 0003 is accepted, and AGENTS.md no longer says the server binds to `127.0.0.1` with no exception.

**Drift:** decision — the plan's ADR filename was `0003-*.md` with no fixed slug → `0003-the-app-is-reachable-only-through-127-0-0-1-on-the-host-or-in-a-container.md`, and 0003 restates 0002 in full instead of amending only the bind and token rules, because a superseded ADR stops being binding and 0002's exact-bytes and data-local rules must stay in force.

## Phase 2 — The server can listen on a configured interface and use a fixed token, with the checks unchanged

- **Executor:** lz-build → routed to lz-tdd
- **Status:** in-progress

**Routed:** `resolveToken` and the `0.0.0.0`-bound refusal cases (T1.9, Tier 1 integration in `test-strategy.md`) are specifiable before the code, which is lz-tdd's discipline. Run `/lz-tdd containerized-application` to execute it. Phase 3 depends on this phase's `DP_BIND_HOST` and `DP_TOKEN` and is not started.

## Phase 2 — The server can listen on a configured interface and use a fixed token, with the checks unchanged

- **Executor:** lz-tdd
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `src/server/token.ts` (new): `resolveToken(env, random)` returns `{ token, fixed }`.
  - Without `DP_TOKEN`, or with it empty, the token is `random()` and `fixed` is false.
  - A `DP_TOKEN` of 32 or more characters is the token, with `fixed` true.
  - A shorter one throws `DP_TOKEN must be at least 32 characters (it has N). Generate one with: openssl rand -hex 32`.
- `src/server/token.test.ts` (new): 4 unit tests covering unset, empty, 32 characters and 31 characters.
- `src/server/http.ts`: `ServerOptions.host?` (default `127.0.0.1`) is passed to `server.listen`. `PigeonServer.address` reports the bound address. `ownOrigin` and the `Host` check are unchanged at `127.0.0.1:<port>`.
- `src/server/http.int.test.ts`:
  - The refusal table moved into `refusalCases` and `expectRefused`. This is a test-only refactor: 34 tests passed before and after it.
  - A new describe block, `a server bound to 0.0.0.0 (the container)`, asserts that the server listens on `0.0.0.0`, that the token exchange plus `list-calls` succeed through `127.0.0.1`, and that all 8 refusal cases answer 403 with nothing sent or recorded.
  - The default describe block asserts the default bind is `127.0.0.1`.
- `src/server/main.ts`:
  - `host: process.env.DP_BIND_HOST || undefined`, and the token comes from `resolveToken(process.env, random)`.
  - When `fixed`, the startup line is `DigitalPigeon listening: http://127.0.0.1:<port>/ (token from DP_TOKEN)`. Otherwise the line is unchanged.
  - `openInChrome` always gets the token URL.
  - The environment comment lists both variables.
- `context/foundation/test-strategy.md`: the T1.9 row names the 0.0.0.0-bound cases, the red run and `token.test.ts`. The frontmatter has a `revised: 2026-11-30` line.

**Verification**

Red, before any change to `token.ts` (a stub that throws) and `http.ts`:

```
$ npx vitest run --project unit src/server/token.test.ts
     × without DP_TOKEN the token is random and not fixed
     × an empty DP_TOKEN counts as unset
     × DP_TOKEN of 32 or more characters is the token, and fixed
     × DP_TOKEN shorter than 32 characters is refused, naming the variable
AssertionError: expected [Function] to throw error matching /DP_TOKEN/ but got 'not implemented'
      Tests  4 failed (4)
$ npx vitest run --project integration src/server/http.int.test.ts
     × listens on 0.0.0.0
     × the default server listens on 127.0.0.1 only
AssertionError: expected undefined to be '0.0.0.0' // Object.is equality
      Tests  2 failed | 43 passed (45)
```

The 0.0.0.0 success and refusal cases passed at that point, because the `host` option was ignored and the server listened on `127.0.0.1`. Their red run is the mutation named in plan.md: with `ownOrigin` and the `Host` comparison built from `options.host` (`http.ts:110`, `:162` during the run):

```
     × the token exchange and an operation succeed through 127.0.0.1
      Tests  1 failed | 44 passed (45)
# restored
      Tests  45 passed (45)
```

Wiring check of the built server (`npm run build`, then `node dist/server/main.mjs`):

```
$ DP_OPEN_BROWSER=0 DP_PORT=4391 DP_BIND_HOST=0.0.0.0 DP_TOKEN=<40 chars> node dist/server/main.mjs
DigitalPigeon listening: http://127.0.0.1:4391/ (token from DP_TOKEN)
$ grep -c <the token> run.log
0
$ lsof -nP -iTCP:4391 -sTCP:LISTEN
*:4391
$ curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:4391/?token=<token>"
303
$ DP_OPEN_BROWSER=0 DP_PORT=4392 DP_TOKEN=short node dist/server/main.mjs; echo "exit $?"
Error: DP_TOKEN must be at least 32 characters (it has 5). Generate one with: openssl rand -hex 32
exit 1
```

The plan's commands:

```
$ npm run test:unit
 Test Files  17 passed (17)
      Tests  431 passed (431)
$ npx vitest run --project integration src/server/http.int.test.ts
 Test Files  1 passed (1)
      Tests  45 passed (45)
$ npm run typecheck && npm run lint
(tsc: no output)
All matched files use the correct format.      (after npm run lint:fix re-wrapped main.ts)
$ npm run test:e2e
  112 passed (1.6m)
$ grep -n "0.0.0.0" context/foundation/test-strategy.md
39:| T1.9 | A page from another origin, ...
$ npm run test:integration
 Test Files  16 passed (16)
      Tests  415 passed (415)
```

PASS: with both variables unset, the server binds `127.0.0.1` and prints the token URL as before (e2e, which parses that line, passes). With them set, it binds the given interface, accepts the fixed token without printing it, and refuses every T1.9 case. The guard against checking `Host`/`Origin` against the bind address was shown red.

**Drift:** decision — the plan listed `ServerOptions.host` only → `PigeonServer.address` was added too, because the bind address could not be asserted otherwise (the refusal cases pass whether or not the option reaches `listen`). The `main.ts` wiring is verified by running the built server, not by a test, because a unit test of it would assert only that `main.ts` passes values through. The startup line printed when `DP_TOKEN` is set is not covered by e2e, which runs without `DP_TOKEN`, so phase 3's `docker compose logs` check is its automated-equivalent check. A short `DP_TOKEN` exits with the full stack trace from `main()`'s generic catch (`main.ts`), not a one-line message. That is left as is: the first line names the variable.

## Phase 3 — `docker compose up -d --build` runs app `0.0.1-alfa` and Mongo, the bookmark URL logs in, and the database status is `up`

- **Executor:** lz-build
- **Status:** in-progress
- **Started:** 2026-11-30
- **Finished:** —

**Changed**
- `package.json:4`, `package-lock.json:3,9`: `0.0.1-alfa`, set by `npm version 0.0.1-alfa --no-git-tag-version`.
- `Dockerfile` (new), two stages on `node:22.22.2-alpine`:
  - Build stage: `npm ci`, then `npm run build`.
  - Runtime stage: `NODE_ENV=production`, `npm ci --omit=dev`, `dist/` copied from the build stage, `USER node`, `ENV DP_BIND_HOST=0.0.0.0 DP_OPEN_BROWSER=0 DP_PORT=4380`, `EXPOSE 4380`, and the exec-form `CMD ["node", "dist/server/main.mjs"]`.
- `.dockerignore` (new): `node_modules dist out .env .env.* context test-results playwright-report .git`.
- `docker-compose.yml`: new `app` service.
  - `build: .`, `image: digital-pigeon:0.0.1-alfa`, `restart: unless-stopped`, `depends_on: [mongo]`, `ports: ['127.0.0.1:4380:4380']`.
  - Environment: `DP_MONGO_HOST: mongo`, `DP_MONGO_PORT: '27017'`, and `MONGO_ROOT_USER`, `MONGO_ROOT_PASSWORD` and `DP_TOKEN` from `.env` with `:?` guards.
  - A header comment covers the equal-port rule, the `127.0.0.1`-only publish, and `DP_PORT=4381 npm start` for local targets.
- `.env.example`: `DP_TOKEN=` with a comment (32+ characters, `openssl rand -hex 32`, bookmark URL).
- `.env` (untracked, local): a `DP_TOKEN` line generated with `openssl rand -hex 32` was appended. The value was not printed.

**Verification**

Commands run in the host shell, with `.env` sourced (`set -a; . ./.env; set +a`) for the curl steps. Host `npm start` was not running (`lsof` showed nothing on 4380).

```
$ docker compose up -d --build && sleep 5 && docker compose ps
 digital-pigeon:0.0.1-alfa  Built
 Container digitalpigeon-mongo-1  Running          (not recreated; volume untouched)
 Container digitalpigeon-app-1  Started
app  digital-pigeon:0.0.1-alfa  running  127.0.0.1:4380->4380/tcp
mongo  mongo:8.0.34  running  127.0.0.1:27017->27017/tcp
$ docker compose port app 4380
127.0.0.1:4380
$ docker compose logs app | grep "DigitalPigeon listening"
app-1  | DigitalPigeon listening: http://127.0.0.1:4380/ (token from DP_TOKEN)
$ docker compose logs app | grep -c "$DP_TOKEN"
0
$ curl -s -o /dev/null -w '%{http_code}\n' -c dp.jar "http://127.0.0.1:4380/?token=$DP_TOKEN"
303
$ curl -s -b dp.jar -X POST -H 'Origin: http://127.0.0.1:4380' http://127.0.0.1:4380/api/db-status
{"status":"up","configPath":"/home/node/.config/DigitalPigeon/config.json","database":"digital_pigeon"}
$ curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Origin: http://127.0.0.1:4380' http://127.0.0.1:4380/api/db-status
403
$ curl -s -o /dev/null -w '%{http_code}\n' -b dp.jar http://localhost:4380/
403
$ curl -s -o /dev/null -w '%{http_code}\n' -H "Cookie: dp_4380=$DP_TOKEN" http://localhost:4380/
403
$ docker compose restart app && sleep 3 && curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:4380/?token=$DP_TOKEN"
303
$ docker compose exec app node -e "console.log(require('./package.json').version)"
0.0.1-alfa
$ docker compose exec app id -un
node
# history written by host npm start, read through the container (read-only):
$ curl ... -X POST .../api/list-calls        → calls length 2
$ docker compose exec -T mongo mongosh ... digital_pigeon --eval "db.sends.countDocuments()"
2
```

Every scripted step matches plan.md. A2 (the app reaches `mongo` by service name, `authSource=admin`) holds: the status is `up`. A4 (production dependencies are enough) holds: the server starts and serves. A5 holds: the publish is `127.0.0.1:4380`, not `0.0.0.0`.

Not yet run: the manual observation in plan.md. That step opens the bookmark in Chrome, sends a GET to a public URL from the container, sees it in History, and then sees that call from host `npm start`. It writes a record into the author's history database, so it is left to the author. The status stays `in-progress` until it is done.

**Drift:** decision — plan.md's `localhost` refusal check used `-b dp.jar`. curl does not send a cookie stored for `127.0.0.1` to `localhost`, so that command proves only a missing cookie. A second command sending the cookie explicitly was added, and it is refused by the `Host` check alone. A `DP_TOKEN` was generated into the untracked `.env`, which `.env.example` documents but plan.md did not list as a step. The compose `:?` guard requires it. The `configPath` in the status response points inside the container. That is the out-of-scope item in plan.md and does not appear to the author while the env vars are set.

## Phase 3 — `docker compose up -d --build` runs app `0.0.1-alfa` and Mongo, the bookmark URL logs in, and the database status is `up`

- **Executor:** lz-build
- **Status:** blocked
- **Started:** 2026-11-30
- **Finished:** —

**Blocked on:** a defect in plan.md (below), plus the author's manual Chrome observation recorded in the previous Phase 3 section. The scripted verification in that section still stands.

**Verification**

```
# .env without the DP_TOKEN line, passed with --env-file
$ docker compose --env-file <.env minus DP_TOKEN> config --services
error while interpolating services.app.environment.DP_TOKEN: required variable DP_TOKEN is missing a value: set DP_TOKEN in .env (openssl rand -hex 32)
$ docker compose --env-file <.env minus DP_TOKEN> ps mongo
error while interpolating services.app.environment.DP_TOKEN: required variable DP_TOKEN is missing a value: ...
```

FAIL: without `DP_TOKEN`, every compose command fails, including those that name only `mongo`.

**Drift:** defect — plan.md (phase 3) assumed a `${DP_TOKEN:?…}` guard on the `app` service is as harmless as the existing `MONGO_ROOT_*` guards. Compose interpolates the whole file for every command. A `.env` without `DP_TOKEN` (an older checkout's `.env`, or a fresh copy of `.env.example` with `DP_TOKEN=` empty) now stops `docker compose up -d mongo`, `exec mongo` and `ps`. That breaks the integration-test prerequisite in AGENTS.md ("Database: `docker compose up -d`") and the `mongo-global-setup.ts:53` hint. A related effect: AGENTS.md's Database command `docker compose up -d` now also starts the app container, which holds `127.0.0.1:4380` and makes plain host `npm start` fail with "Port 4380 is in use". This invalidates phase 4's assumption that the Checks table only gains a row. The Database row's command, and possibly the `mongo-global-setup.ts` message, change too. Options for `lz-plan revise`:
- `DP_TOKEN: ${DP_TOKEN:-}`, so a missing token falls back to a random one, printed in `docker compose logs` as on the host. The bookmark works only when the token is set.
- Put the `app` service under a compose profile (`profiles: [app]`, started with `docker compose --profile app up -d`). Mongo-only commands are then unaffected, but the one-command start becomes two words longer.
- Keep the guard and change every Mongo-only instruction to require `DP_TOKEN`.

## Phase 3 — `docker compose up -d --build` runs app `0.0.1-alfa` and Mongo, the bookmark URL logs in, and the database status is `up`

- **Executor:** lz-build
- **Status:** in-progress
- **Started:** 2026-11-30
- **Finished:** —

**Changed**
- `docker-compose.yml`: the `app` service's `DP_TOKEN` is `${DP_TOKEN:-}` (was `${DP_TOKEN:?…}`), with a comment on why there is no guard (plan.md revision 2). Everything else from the first Phase 3 section is unchanged.

**Verification**

The scripted checks in the first Phase 3 section still apply. The revision-2 checks:

```
$ docker compose --env-file <.env without the DP_TOKEN line> config --services
mongo
app
$ docker compose --env-file <.env without the DP_TOKEN line> up -d app && docker compose logs app | grep "DigitalPigeon listening"
 Container digitalpigeon-app-1  Started
app-1  | DigitalPigeon listening: http://127.0.0.1:4380/?token=<64 hex>        (value redacted here)
$ docker compose up -d app          (real .env)
app-1  | DigitalPigeon listening: http://127.0.0.1:4380/ (token from DP_TOKEN)
$ curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:4380/?token=$DP_TOKEN"
303
$ docker compose ps
app  digital-pigeon:0.0.1-alfa  running  127.0.0.1:4380->4380/tcp
mongo  mongo:8.0.34  running  127.0.0.1:27017->27017/tcp
```

PASS for every scripted step, including revision 2. Compose no longer fails without `DP_TOKEN`, a missing token falls back to a random one printed in the logs, and the real `.env` restores the bookmark.

Still outstanding: the manual observation in plan.md. That step opens the bookmark in Chrome, sends a GET to a public URL from the container, sees it in History, and then sees that call from host `npm start`. It writes a record into the author's history database, so the author runs it. Status stays `in-progress` until then. The read-only half of the shared-history check (host-written calls listed through the container, 2 of 2) is recorded in the first Phase 3 section.

**Drift:** none (the defect in the previous section is resolved by plan.md revision 2)

## Phase 4 — The documentation matches what runs

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- `context/foundation/infrastructure.md`:
  - Frontmatter `updated: 2026-11-30`, and `platform:` names the local Docker image.
  - A "Revised 2026-11-30" paragraph under Decision (ADR 0003, container, `127.0.0.1:4380:4380`, `DP_TOKEN`, host server for local targets).
  - A new Distribution row, "Local server in a Docker container", marked chosen for daily use. The host row is kept as chosen for host-loopback targets.
  - The risk row "App server reachable from other machines or other origins" names the container's bind and publish, and `DP_TOKEN`.
- `README.md`: one-line description plus a "Run" section. It covers `.env` setup, `docker compose up -d --build`, the bookmark, `127.0.0.1` rather than `localhost`, the random-token fallback in `docker compose logs app`, `DP_PORT=4381 npm start` for APIs on this machine, `docker compose stop app`, and `docker compose up -d mongo` for development and tests.
- `AGENTS.md` Checks table:
  - New "Run (container)" row: `docker compose up -d --build`.
  - The "Database" row is now `docker compose up -d mongo`, with a note that plain `up -d` also starts the app on 4380.
  - The Integration note says `docker compose up -d mongo`.
  - oxfmt re-padded the table columns.
- `test-support/mongo-global-setup.ts:53`: the hint says `docker compose up -d mongo`. Message text only.

**Verification**

```
$ npm run lint && npm run typecheck
All matched files use the correct format.          (after npm run lint:fix)
typecheck exit 0
$ docker compose up -d --build
 Container digitalpigeon-app-1  Recreated
 Container digitalpigeon-app-1  Started
$ curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:4380/?token=$DP_TOKEN"
303
$ grep -rn "docker compose up -d\b" AGENTS.md README.md test-support/ | grep -v "mongo\|--build"
(no output, exit 1)
$ grep -rnE "docker compose up" AGENTS.md README.md test-support/ context/foundation/infrastructure.md
AGENTS.md:41      `docker compose up -d --build`   (Run (container))
AGENTS.md:43      `docker compose up -d mongo`     (Database)
AGENTS.md:45      `docker compose up -d mongo`     (Integration)
README.md:11      docker compose up -d --build
README.md:29      `docker compose up -d mongo`
test-support/mongo-global-setup.ts:53   `docker compose up -d mongo`
context/foundation/infrastructure.md:43 (container distribution row)
$ npx vitest run --project integration test-support/capture-server.int.test.ts
      Tests  9 passed (9)
```

PASS: the AGENTS.md "Run (container)" row runs as written and the bookmark logs in. No instruction tells a reader to start the whole stack only to get the database. The second grep (`-E`, every form) cross-checks the plan's `\b` pattern, which is text matching only. The integration suite still loads after the hint change.

**Drift:** decision — plan.md listed infrastructure.md's Decision and Distribution rows → the frontmatter `updated:`/`platform:` were updated too, so the file's summary matches its body. README also got a one-line description, because it held only the title. The `docker-compose.yml:7` backup comment (`$MONGO_ROOT_USER` on the host) stays unfixed, as plan.md's Out of scope says.

## Phase 2 — The server can listen on a configured interface and use a fixed token, with the checks unchanged

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- Review finding F2 (review.md, fix now): the header comments of `src/server/http.ts:1-5` and `src/server/main.ts:1-4` cite ADR 0003 and describe the configurable bind (`ServerOptions.host` / `DP_BIND_HOST`, default 127.0.0.1) and `DP_TOKEN`. `http.ts` states that Host and Origin stay `127.0.0.1:<port>` whatever the bind. Comment text only; no code changed. The other ADR 0002 citations stay, as review.md F2 records.

**Verification**

```
$ grep -n "ADR 0002\|Bound to 127" src/server/http.ts src/server/main.ts
src/server/http.ts:165:      // Every endpoint refuses an Origin that is not the server's own (ADR 0002). ...
$ npm run lint
All matched files use the correct format.
$ npm run typecheck
typecheck exit 0
```

PASS: neither header states 0002's fixed bind or per-launch-only token. The remaining `http.ts:165` citation is one of the eight review.md F2 lists as accurate.

**Drift:** none — review.md F2 named these two comments and this change touches only them.

## Phase 2 — The server can listen on a configured interface and use a fixed token, with the checks unchanged

- **Executor:** lz-tdd (token character set), lz-build (the rest)
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed** — fixes for `/code-review` findings 1–4, chosen by the author ("fix 1-4"). Findings 5–9 are not applied (see Drift).
- `src/server/token.ts`: `DP_TOKEN` must match `^[A-Za-z0-9_-]+$`, after the length check. The error names the allowed characters and says base64 output has `+ / =`. Reason: `?token=` decodes `+` to a space, and Set-Cookie ends the value at `;` or a space and throws on non-ASCII, so such a token locks the user out with a 403 or a 500.
- `src/server/token.test.ts`: 5 refusal cases (`+`/`/`, `;`, space, non-ASCII, `=`) and 1 acceptance case for `A-Z a-z 0-9 _ -`.
- `src/server/main.ts`: `resolveToken` runs first in `main()`, before `resolveDbConfig` and `connection.start()`, so an invalid `DP_TOKEN` stops the launch before a Mongo connection begins. `openInChrome(url, fixed)`: when the token came from `DP_TOKEN`, the "Could not open Chrome" hint says to add `?token=<DP_TOKEN>`, since the printed URL leaves it out.
- `e2e/support.ts`: `launchWithTestDatabase` clears `DP_TOKEN`, `DP_BIND_HOST`, `DP_MONGO_HOST` and `DP_MONGO_PORT` in the spawned server's environment.

**Verification**

```
$ npx vitest run --project unit src/server/token.test.ts      (before the token.ts change)
     × DP_TOKEN with base64 with + and / is refused, naming the allowed characters
     × ... a semicolon / a space / non-ASCII / padding =  (5 failed)
AssertionError: expected [Function] to throw an error
      Tests  5 failed | 5 passed (10)
$ npx vitest run --project unit src/server/token.test.ts      (after)
      Tests  10 passed (10)
$ DP_TOKEN=short ... node dist/server/main.mjs
Error: DP_TOKEN must be at least 32 characters (it has 5). ...        0.226 total
$ DP_TOKEN='ab+/…' ... node dist/server/main.mjs
Error: DP_TOKEN may contain only A-Z a-z 0-9 _ - (base64 output has + / =). ...   0.174 total
$ DP_TOKEN=$(openssl rand -hex 32) npx playwright test e2e/bodies.spec.ts   (DP_TOKEN line removed from e2e/support.ts)
    Error: page.goto: net::ERR_HTTP_RESPONSE_CODE_FAILURE at http://127.0.0.1:50185/
  1 failed
$ DP_TOKEN=$(openssl rand -hex 32) npx playwright test e2e/bodies.spec.ts   (fix restored)
  9 passed (11.6s)
$ npm run test:unit
      Tests  437 passed (437)
$ DP_TOKEN=$(openssl rand -hex 32) npm run test:e2e
  112 passed (1.6m)
$ npm run lint && npm run typecheck
All matched files use the correct format.   typecheck exit 0
$ docker compose up -d --build; curl … "/?token=$DP_TOKEN"
login 303
app-1  | DigitalPigeon listening: http://127.0.0.1:4380/ (token from DP_TOKEN)
```

PASS: each new refusal and the e2e environment fix were seen failing without their change. The running container was rebuilt with the fixes and the bookmark still logs in. The `main.ts` reordering and the Chrome hint have no automated test. The launch timings show the process exits at the token check, and the hint is a string.

**Drift:** decision — `e2e/support.ts` is outside phase 2's named paths. It changed because a `DP_TOKEN` exported in the shell made every e2e spec fail. `/code-review` findings not applied, by the author's choice: 5 (`DP_MONGO_HOST` not validated), 6 (UI packages in the runtime image), 7 (equal-port rule enforced only by a comment), 8 (the container's bridge-network address reaches the server with only the token checked; ADR 0003's "only through 127.0.0.1" overstates this), 9 (`PigeonServer.address` used only by tests).

## Phase 3 — `docker compose up -d --build` runs app `0.0.1-alfa` and Mongo, the bookmark URL logs in, and the database status is `up`

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- Nothing. This section records the manual observation that plan.md phase 3 requires. The scripted checks are in the earlier Phase 3 sections.

**Verification**

```
$ curl … 127.0.0.1:4380/?token=$DP_TOKEN  → 303
$ curl … 127.0.0.1:4380/                  → 403
$ curl … localhost:4380/?token=$DP_TOKEN  → 403
$ open -a "Google Chrome" "http://127.0.0.1:4380/?token=$DP_TOKEN"   (token read from .env, not printed)
Author, in Chrome against the rebuilt container: "wokrs well" — the app logs in, a GET to a public URL is sent and appears in History.
```

PASS: the author's observation completes the done-when. The first Chrome attempt returned 403. The address opened then lacked the token value, and the three curl checks show the server answering as designed. The optional host `npm start` cross-check was not reported. The phase 3 read-only check (the container lists the host-written calls) already covers the shared history in the other direction.

**Drift:** none

## Phase 4 — The documentation matches what runs

- **Executor:** lz-build
- **Status:** done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

**Changed**
- Review finding F4 (review.md, second pass, fix now): `context/foundation/test-strategy.md:39`, T1.9 coverage cell. It now names the token character set (`A-Z a-z 0-9 _ -`, with `+ / = ;`, space and non-ASCII refused, shown red) and the e2e environment clearing in `e2e/support.ts` (shown red with `DP_TOKEN` exported). Per the observation-log entry 2026-11-24 (promoted to a standing rule by lz-lessons on 2026-11-30).

**Verification**

```
$ grep -c "A-Z a-z 0-9 _ -" context/foundation/test-strategy.md
1
$ awk -F'|' '/^\| T1.9/{print NF}' …; awk -F'|' '/^\| T1.8/{print NF}' …
7
7
$ test -f src/server/token.test.ts; test -f e2e/support.ts
exists src/server/token.test.ts
exists e2e/support.ts
$ grep -n "DP_TOKEN: undefined\|DP_BIND_HOST: undefined\|DP_MONGO_HOST: undefined\|DP_MONGO_PORT: undefined" e2e/support.ts | wc -l
4
```

PASS: the row names the coverage that exists, keeps the table's column count, and cites paths that exist. The red runs it cites are recorded in the Phase 2 section dated 2026-11-30 (code-review fixes).

**Drift:** none — review.md F4 named this row and only this row changed.
