---
adr: 0003
title: The app is a local web app reachable only through 127.0.0.1, on the host or in a container
status: accepted
date: 2026-11-30
deciders: author
supersedes: 0002
superseded-by: null
source: changes/containerized-application/plan.md; changes/containerized-application/frame.md; changes/containerized-application/spike-container-network.md; conversation (2026-11-30)
produced-by: lz-adr
---

# 0003. The app is a local web app reachable only through 127.0.0.1, on the host or in a container

## Context

0002 made DigitalPigeon a local web app: a Node server on the author's machine owns sending (`undici`) and storage
(MongoDB in Docker), serves the React UI to the author's browser, and is bound to `127.0.0.1`. Every request needs the
server's own `Host` and `Origin` and a cookie obtained from a per-launch random token, which the server prints and
opens in Chrome.

Since then the author asked to run the server itself in a container (change `containerized-application`). The goals,
from the author's answers in `frame.md`: no Node on the machine, one command that starts the app and MongoDB, and a
versioned image (`0.0.1-alfa`). The author also asked for a "Stable bookmark" and to keep host `npm start`
("Keep both").

Three facts from that change bound this decision:

- **Inside a container, a loopback bind is unreachable from the host.** A server bound to `0.0.0.0` in a bridge
  container and published as `127.0.0.1:<p>:<p>` is reachable from the Mac, and the `Host` header arrives as
  `127.0.0.1:<p>` (`spike-container-network.md`). With Docker Desktop's default configuration, host networking did
  not make a container's `127.0.0.1` bind reachable.
- **A container cannot send to the Mac's `127.0.0.1`.** `http://127.0.0.1:…` and `http://localhost:…` were refused
  from bridge and host-mode containers. Only `host.docker.internal` reaches the Mac, and it changes the URL and `Host`
  on the wire (`spike-container-network.md`). The author calls local and VPN APIs often and expects the same URLs to
  keep working ("Common, same URLs").
- **The per-launch token cannot give a stable bookmark.** It is new on every start (`src/server/main.ts:94`), and a
  container cannot open the author's Chrome.

What 0002 decided about exact bytes, data staying local, no hosting, the `Host`/`Origin`/cookie checks and the CSP is
unchanged by these facts and is restated below, so that this record alone is binding.

## Decision

DigitalPigeon is a local web app. A Node server owns HTTP sending (`undici`) and storage (MongoDB in Docker), and
serves the React UI to the author's browser. The browser holds no database access and sends no target request itself.
The server runs either on the host (`npm start`, `npm run dev`) or in a container started by `docker compose`.

The server must be reachable only through `127.0.0.1` on the author's machine:

- On the host it binds `127.0.0.1`.
- In a container it binds the interface named by `DP_BIND_HOST` (`0.0.0.0`). It is published only as
  `127.0.0.1:<port>:<port>`, with the same port on both sides, because the `Host`, `Origin` and cookie checks use the
  port the server listens on.
- `DP_BIND_HOST` is set only by the container's image and compose file, never by the host path.

Every request still must carry the server's own `Host` (`127.0.0.1:<port>`) and the per-port `HttpOnly;
SameSite=Strict` cookie obtained from the token. It is refused if it carries any other `Origin`, and every operation
must carry the server's own `Origin`.

The token is random per launch unless `DP_TOKEN` is set. In the container, `DP_TOKEN` comes from the untracked `.env`,
so the bookmark `http://127.0.0.1:<port>/?token=<DP_TOKEN>` survives restarts. A token taken from `DP_TOKEN` is never
printed to the log.

Requests to targets on the author's machine (`127.0.0.1`, `localhost`) are sent from the host server, not the
container. The container never rewrites a target URL. The CSP stays a response header on the built UI, there are no
CORS headers, and response bodies remain untrusted input that is never rendered as live HTML.

## Alternatives

| Option | Why it lost |
|---|---|
| Keep 0002 unchanged (host server only) | Does not meet the author's goals of no Node on the machine, one command and a versioned image. |
| Docker host networking, keeping the `127.0.0.1` bind inside the container | With Docker Desktop's default configuration it worked in neither direction (`spike-container-network.md`). Re-testing with the setting enabled was offered and not chosen. |
| Rewrite `127.0.0.1`/`localhost` targets to `host.docker.internal` inside the container | The recorded request would differ from the bytes on the wire, which breaks 0002's exact-bytes premise and test-strategy T1.3. Offered and declined: the author runs host `npm start` for local targets. |
| Edit target URLs to `host.docker.internal` by hand | Records a URL that is not the one the author means, and the saved environments diverge between host and container. The author chose host `npm start` instead. |
| Token generated once by the container and kept in a volume | Same protection as `DP_TOKEN`, with a new persisted file and a one-time copy from the logs. The author chose `.env`. |
| No token in the container, `Host`/`Origin` checks only | A local program can fake `Host` and `Origin`, so it could read stored credentials or send as the author. Declined. |
| Hosted web app, Electron, browser-only app | Rejected in 0002 for reasons that still hold: data and tokens leave the machine, Electron's packaging and approval cost, and a browser `fetch` cannot send exact bytes. |

## Consequences

**Gained:**
- The app and MongoDB start with `docker compose up -d`, with no Node or build step on the host.
- A versioned image (`digital-pigeon:0.0.1-alfa`) exists.
- A bookmark logs in across restarts.
- The host path is unchanged when `DP_BIND_HOST` and `DP_TOKEN` are unset.

**Given up:**
- The container cannot reach APIs on the author's machine. The author must know which way to run the app for which
  target, and a send to `127.0.0.1` from the container fails, or reaches the container itself, and is still recorded.
- Inside the container, the server no longer has the loopback bind as a second line of defence. Only the Docker port
  publish keeps it off the network.
- A fixed token lives in plain text in `.env` and in the bookmark. Anyone who can read either can use the app until the
  token is changed. A per-launch token limited that window to one run.
- Host and container both default to port 4380, so running both needs `DP_PORT` on one of them.

**Watch for:**
- A port mapping other than `127.0.0.1:<p>:<p>` with equal ports, such as `4380:4380` (all interfaces) or
  `127.0.0.1:5000:4380`. The first exposes stored credentials to the network. The second makes every request fail
  the `Host` check.
- `DP_BIND_HOST` set outside the container, or `DP_TOKEN` printed anywhere.
- Calls in history to `127.0.0.1`/`localhost` targets that failed from the container, a sign the "host for local
  targets" rule is not working in practice. Revisit with Docker host networking enabled, or a different runtime.
- Any route or websocket added without the `Host`, cookie and `Origin` checks (unchanged from 0002).
- A hosted version proposed on the strength of the container image. Hosting reopens the PRD's non-goals (accounts, data
  leaving the machine, redaction) and needs its own decision.
