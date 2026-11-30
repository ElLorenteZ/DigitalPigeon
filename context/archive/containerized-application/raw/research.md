---
change_id: containerized-application
produced-by: lz-research
questions: 5
updated: 2026-11-30
---

# Research: running the server in a container with MongoDB settings from container variables

## Questions asked
1. What does startup assume about the host, and which of those assumptions fail inside a container? — **answered**
2. Where do MongoDB connection settings come from, and what else hardcodes host or port? — **answered**
3. What does a runnable server need: build output, runtime dependencies, Node version? — **answered** (Node version partially)
4. Where does the version string live and what reads it? — **answered**
5. What do the ADRs, AGENTS.md and archive records constrain? — **answered**

## Findings

### 1. Startup assumptions about the host

**Answer:** Four startup behaviours assume the process runs directly on the author's machine. It binds to loopback, it accepts only `Host: 127.0.0.1:<listened port>` and the matching Origin, it opens Chrome with `execFile`, and it looks for `config.json` in an OS-specific user-data directory under `homedir()`.

**Evidence**
- `src/server/http.ts:199` — `server.listen(options.port, '127.0.0.1', ...)`. The bind address is a literal, not an option. Inside a container, a loopback bind is unreachable through a published port.
- `src/server/http.ts:103` — `ownOrigin = () => \`http://127.0.0.1:${port}\``, where `port` is the port actually listened on (`http.ts:101`, set after listen).
- `src/server/http.ts:155` — every request is refused unless `req.headers.host === \`127.0.0.1:${port}\``. `src/server/http.int.test.ts:483` asserts that `localhost:PORT` is refused.
- `src/server/http.ts:159`, `:181` — an Origin other than `ownOrigin()` is refused, and `POST /api/*` requires it.
- `src/server/http.ts:102`, `:167` — the session cookie is named `dp_${port}`, the listened port.
- `src/server/main.ts:94` — a random token is generated on each launch. `main.ts:119-121` prints `DigitalPigeon listening: http://127.0.0.1:<port>/?token=<token>` to stdout as one line.
- `src/server/main.ts:122` — `openInChrome(url)` runs unless `DP_OPEN_BROWSER=0`. `main.ts:45-58` runs `open -a "Google Chrome"`, `cmd /c start` or `google-chrome`. A failure is logged with "Open the URL above yourself" and does not stop the server.
- `src/server/main.ts:29-43`, `:74` — `config.json` path comes from `homedir()` plus platform. In a Linux container this resolves to `$XDG_CONFIG_HOME/DigitalPigeon/config.json` or `~/.config/DigitalPigeon/config.json`.
- `src/server/main.ts:97` — port comes from `DP_PORT`, default 4380 (`main.ts:25`).
- `src/server/main.ts:130-131` — SIGINT and SIGTERM close the server and Mongo client, then exit 0.

**Verified by:** reading only

**Confidence:** high — every check above sits on one code path in `createServer`.

### 2. MongoDB connection settings

**Answer:** From the environment, only `MONGO_ROOT_USER`, `MONGO_ROOT_PASSWORD` and `DP_MONGO_DB` are read. Host and port are constants. The same `127.0.0.1:27017` literal is repeated in test support, independently of `db-config.ts`.

**Evidence**
- `src/core/db-config.ts:24-25` — `HOST = '127.0.0.1'`, `PORT = 27017`, used for both sources (`:54-55`, `:88-89`).
- `src/core/db-config.ts:46` — the env source applies only when both user and password are set. Otherwise it falls back to `config.json` (`:59-77`), whose schema (`:27-31`) has no host or port field.
- `src/core/db-config.ts:42-43` — `DP_MONGO_DB` overrides the database name from either source. Default `digital_pigeon` (`:23`).
- `src/core/db-config.ts:94-99` — `mongoUri` builds `mongodb://user:pw@host:port/?authSource=admin`. Auth is always against `admin`, which matches the root user created by `MONGO_INITDB_ROOT_*` (`docker-compose.yml:15-16`).
- `src/core/db-config.test.ts:24-25`, `:122-125` — unit tests assert host `127.0.0.1` and port `27017`.
- `test-support/mongo-global-setup.ts:35-43`, `:53` — integration setup builds its own URI with `@127.0.0.1:27017` and does not call `resolveDbConfig`.
- `test-support/e2e-database.ts:29-47` — e2e reads user and password from `.env` and passes `host: '127.0.0.1', port: 27017` to `mongoUri`.
- `e2e/support.ts:94-95` — e2e spawns `node dist/server/main.mjs` on the host with `DP_PORT=0`, `DP_OPEN_BROWSER=0` and the `dp_test_*` database env. It reads the URL from stdout (`:146`).
- `src/server/main.ts:102-113`, `src/shared/ipc-contract.ts:549`, `src/renderer/app.tsx:1522` — the status indicator shows `configPath` or "Create <configPath>" when not configured. No host or port is shown.
- `docker-compose.yml:13` — Mongo is published on `127.0.0.1:27017` only. There is no app service and no custom network.

**Verified by:** text search (`git grep` for `127.0.0.1`, `27017`, `MONGO_`, `mongoUri`, `resolveDbConfig`), reading

**Confidence:** high

### 3. What a runnable server needs

**Answer:** `npm run build` produces `dist/ui` (static UI) and `dist/server/main.mjs`. The server bundle keeps its dependencies external, so `node_modules` with production dependencies must be present at runtime. Vite is needed only for `DP_DEV=1`.

**Evidence**
- `package.json:14-15` — `build` runs two Vite builds. `start` = `npm run build && node dist/server/main.mjs`.
- `vite.server.config.mts:3-13` — SSR build of `src/server/main.ts`, target `node22`, dependencies external.
- `dist/server/main.mjs` static imports (checked in the current build): `mongodb`, `undici`, `fast-xml-parser`, `zod`, plus `node:` built-ins. One dynamic `import("vite")` (from `main.ts:62`), reached only when `DP_DEV=1` (`main.ts:92`, `:114-115`).
- `src/server/main.ts:93`, `:116` — the UI is served from `path.resolve(here, '../ui')`, so `dist/server` and `dist/ui` must stay siblings.
- `package.json:36-44` — `dependencies` holds `mongodb`, `undici`, `fast-xml-parser`, `zod`, and also `react`, `react-dom`, `monaco-editor`, which are bundled into `dist/ui` and are not needed by the server at runtime.
- `AGENTS.md` Checks table — verified on Node v22.22.2. `package.json` has no `engines` field, and there is no `.nvmrc`.
- No `Dockerfile` or `.dockerignore` exists. `.gitignore` excludes `dist`, `out`, `node_modules`, `.env` and `.env.*` except `.env.example`.

**Verified by:** ran `grep` over the built `dist/server/main.mjs` for imports; reading

**Confidence:** high for dependencies. Medium for the Node version: only the AGENTS.md note and the `node22` build target pin it.

### 4. The version string

**Answer:** The version exists only as `"version": "1.0.0"` in `package.json:4` and twice in `package-lock.json` (`:3`, `:9`). Nothing in `src/` reads it.

**Evidence**
- `package.json:4`, `package-lock.json:3`, `:9`.
- `git grep` over `src/` for `version`, `npm_package`, `productName`, `import.meta.env` and `__APP_VERSION__` finds no reader of the app version. The `dataVersion` and `schemaVersion` hits in archive records are unrelated.

**Verified by:** text search

**Confidence:** high. `0.0.1-alfa` is a valid semver prerelease identifier, so npm accepts it.

### 5. Constraints from ADRs, AGENTS.md and the archive

**Answer:** ADR 0002 and AGENTS.md make binding to `127.0.0.1` only, and the exact `Host` and `Origin` checks, non-negotiable. A container needs a different bind address inside the container, so it conflicts with the literal text of the rule. The archive records that the author rejected app-managed container lifecycle.

**Evidence**
- `AGENTS.md` Non-negotiable, third bullet: "It binds to `127.0.0.1` only. Every request must carry the server's own `Host`…".
- `context/foundation/decisions/0002-the-app-is-a-local-web-app-served-from-127-0-0-1.md`, "Watch for": "the server bound to anything other than `127.0.0.1`". "Decision": "A Node server, bound to `127.0.0.1` on the author's machine".
- ADR 0002, "Watch for": work-laptop approval "still requires Node and Docker on that machine".
- `context/foundation/infrastructure.md` Decision: "a Node.js server built from source, bound to `127.0.0.1`". Distribution row: `npm start` builds and serves on `127.0.0.1:4380`.
- `context/archive/send-and-record/record.md:67` — "Starting the Mongo container from the app — rejected by the author."
- `context/archive/test-harness/record.md:65-67` — the host shell does not load `.env`, and the backup comment in `docker-compose.yml:7` uses `$MONGO_ROOT_USER` on the host, a defect still unfixed.
- `AGENTS.md` Non-negotiable, fourth bullet — e2e starts the server only through `launchWithTestDatabase()` (`e2e/support.ts`), which spawns it on the host.

**Verified by:** reading

**Confidence:** high

## What the code does not say

- **Host port and container port must be the same number.** The `Host` check (`http.ts:155`), the Origin (`http.ts:103`) and the cookie name (`http.ts:102`) all use the port the process listened on. The printed URL uses it too (`main.ts:119`). A mapping such as `127.0.0.1:5000:4380` makes the browser send `Host: 127.0.0.1:5000`, and every request is refused. Nothing asserts or documents this. `DP_PORT=0` (free port) cannot work through a published port at all.
- **The browser must use `127.0.0.1`, not `localhost`.** This is already true on the host. With Docker it matters more, because Docker Desktop also answers on `localhost`, and `localhost` is refused (`http.int.test.ts:483`).
- **The token reaches the user only through stdout.** In a container, the token URL appears only in `docker compose logs`, and Chrome cannot be opened from inside. The token changes on each container restart (`main.ts:94`), and `restart: unless-stopped` on a sibling service would restart it without the user seeing a new URL.
- **`config.json` silently means "not configured" in a container.** Without the env vars, `resolveDbConfig` reads a container-internal path and reports `not configured — Create /root/.config/DigitalPigeon/config.json` (or similar). That path is not on the host, so following the message does nothing.
- **Env takes precedence over the file only as a pair.** Setting only `MONGO_ROOT_PASSWORD` falls through to the file (`db-config.ts:46`, test at `db-config.test.ts:48-55`). A container with one variable missing reports "not configured", not "missing variable".
- **The variable names are the Mongo root credentials.** The app reads `MONGO_ROOT_USER`/`MONGO_ROOT_PASSWORD`, the same names compose passes to `mongo` as `MONGO_INITDB_ROOT_*`. The app connects as root with `authSource=admin` (`db-config.ts:97`). No app-specific user exists.

## Surprises

1. **Sending to `localhost` changes meaning inside a container.** The app is an HTTP client that sends from the server process with `undici` (ADR 0002, "Exact bytes"). The PRD (`prd.md:58`) and ADR 0002 name reaching `localhost` and VPN-only APIs as a reason the app runs on the user's machine. In a container, a target `http://127.0.0.1:8080` or `http://localhost:…` addresses the container itself, not the author's machine. Existing environments and saved requests whose base URL uses `127.0.0.1` would send somewhere else, and the call record would show the same URL. Integration and e2e tests start capture servers on host `127.0.0.1` (`test-support/capture-server.ts:71`), so they do not cover this. Reaching the host needs `host.docker.internal` or host networking. Whether VPN-only routes are reachable from Docker Desktop's VM is not verified here. This changes what the product does, and change.md does not mention it.
2. **The container contradicts a non-negotiable as written.** AGENTS.md and ADR 0002 say the server binds to `127.0.0.1` only. Inside a container the process must bind a non-loopback interface, so only the host-side port publishing keeps the server local. The rule needs an amendment or a superseding ADR, not only an `infrastructure.md` edit.
3. **e2e and integration tests do not exercise the container.** They spawn `dist/server/main.mjs` on the host (`e2e/support.ts:94`) and hardcode Mongo at `127.0.0.1:27017`. Making host and port configurable for the app does not reach them, and a containerised server has no test path today.

## Prior art found

- `context/archive/local-web-app/` — moved from Electron to the local server; source of the `Host`/`Origin`/token design that now ties correctness to `127.0.0.1:<listened port>`.
- `context/archive/send-and-record/record.md:67-68` — app-managed Mongo container rejected; database-down behaviour is blocking. Still holds.
- `context/archive/test-harness/record.md:65-67` — the host shell does not load `.env`, and the `docker-compose.yml` backup comment is wrong. Still unfixed and relevant to any compose edit.
- `context/foundation/decisions/0002-…md` — binding and check rules. Still accepted.

## Unanswered

- **Which Node 22 patch and base image** match the verified environment. AGENTS.md records v22.22.2 on macOS arm64. A matching `node:22` image tag was not checked.
- **Whether VPN-only and host-`localhost` targets are reachable from a container** on the author's Docker Desktop (`host.docker.internal`, `network_mode: host` support on macOS). Settling this needs a spike, not a read.
- **Whether the author still wants `npm start` on the host** alongside the container. change.md leaves that to the plan.
- **How the token URL is meant to reach the user** from a container: logs, a fixed token from an env var, or something else. This is a product decision with security weight (ADR 0002), not answerable from code.
