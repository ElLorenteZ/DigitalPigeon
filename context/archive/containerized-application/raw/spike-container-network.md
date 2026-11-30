---
produced-by: lz-spike
assumption: On Docker Desktop 4.46.0 (engine 28.4.0, linux/arm64, macOS host), a node:22 container sending with undici 8.12.3 to http://127.0.0.1:<port> reaches a server listening on the macOS host's 127.0.0.1, with the URL and Host header unchanged
verdict: fails
timebox: 30 min / about 10 min
versions: Docker Desktop 4.46.0 (204649), engine 28.4.0; node:22-alpine (Node v22.23.5); host Node v22.22.2; undici 8.12.3
updated: 2026-11-30
---

# Spike: what a container's 127.0.0.1 reaches on Docker Desktop

## Assumption

A container sending to `http://127.0.0.1:<port>` reaches a server on the macOS host's `127.0.0.1`, with the URL and `Host` unchanged, in at least one Docker network mode. If no mode does this, the author's requirement "Common, same URLs" (`frame.md`) cannot be met by a containerised sender. A second check, run alongside: whether a server bound to `127.0.0.1` inside a host-mode container can be reached from the Mac.

## Prediction (written before running)

The author had no prediction ("No idea"). The prediction below was written by the agent before running:

```
Bridge:  container → Mac 127.0.0.1 fails (connection refused). host.docker.internal reaches
         the Mac, but the URL and Host header change.
Host mode (needs "Enable host networking" in Docker Desktop settings):
  inbound: a container server bound to 127.0.0.1 is reachable from the Mac's 127.0.0.1. YES.
  outbound: container → Mac 127.0.0.1. NO: it hits the Docker VM's loopback.
Confidence: medium.
```

## What happened

A raw TCP capture server listened on macOS `127.0.0.1:47001`. It logged the received bytes and answered 200. A one-file `undici.request` sender ran on the host, in a bridge container and in a `--network host` container. A one-file `node:http` server ran in a host-mode container bound to `127.0.0.1:47002`, and in a bridge container bound to `0.0.0.0:47003`, published as `127.0.0.1:47003`.

| From | Target | Result | Bytes at the capture server |
|---|---|---|---|
| macOS host | `http://127.0.0.1:47001` | 200 | `host: 127.0.0.1:47001` |
| bridge container | `http://127.0.0.1:47001` | `ECONNREFUSED` | none |
| bridge container | `http://host.docker.internal:47001` | 200 | `host: host.docker.internal:47001` |
| host-mode container | `http://127.0.0.1:47001` | `ECONNREFUSED` | none |
| host-mode container | `http://localhost:47001` | `ECONNREFUSED` | none |
| host-mode container | `http://host.docker.internal:47001` | 200 | `host: host.docker.internal:47001` |
| macOS `curl` | host-mode container server on `127.0.0.1:47002` | exit 7, connection failed | — |
| macOS `curl` | bridge container on `0.0.0.0:47003`, published `127.0.0.1:47003:47003` | 200, `container:127.0.0.1:47003` | — |

## Verdict: fails

No tested mode lets a container reach macOS `127.0.0.1` through the URL `http://127.0.0.1:…`. The only route to the host is `host.docker.internal`. That route changes the URL and the `Host` header on the wire, so the recorded call no longer matches the request the author made.

## Surprises

1. **Inbound host mode did not work.** The prediction expected a `127.0.0.1` server in a host-mode container to be reachable from the Mac. It was not (curl exit 7). Docker Desktop's host-networking setting was probably off: no settings file holding the flag was found under `~/Library/Group Containers/group.com.docker/`. Host mode then shares the Linux VM's network namespace, not the Mac's.
2. **The container's Node differs from the host's.** `node:22-alpine` resolved to v22.23.5. AGENTS.md records v22.22.2 on the host. An image tag pins a patch only when the tag names one.
3. **Bridge publishing preserves the `Host` the server checks.** With container port equal to host port, the browser-side `Host` arrived as `127.0.0.1:47003`, which is what the check at `src/server/http.ts:155` compares against. This confirms `research.md`'s same-port condition with a passing case.

The outbound results matched the prediction. The outbound question was still worth running: the plan depended on it, and the author had no prediction.

## Not tried

- Docker Desktop with "Enable host networking" switched on in Settings → Resources → Network. The flag's state was not confirmed, and changing the author's Docker settings was outside the spike. This verdict holds for the default configuration only. It does not cover host networking enabled.
- VPN-only targets. The author has no VPN host to test ("No VPN"). Whether a container reaches VPN routes through Docker Desktop is unknown.
- Targets on other loopback addresses (`127.0.0.2`) and IPv6 `[::1]`.
- HTTPS targets, and any request body or header shape beyond a bare `GET`.
- Podman, Rancher Desktop, or Docker Engine on Linux. On Linux, `--network host` shares the host's loopback, so the result there may differ.
- Windows (the work laptop's possible OS, `prd.md:124`).

## What this means for the plan

- With the default Docker Desktop configuration, a containerised server cannot keep "Common, same URLs" for targets on the Mac's loopback. The author must choose before planning. Options include accepting `host.docker.internal` and a changed recorded URL, keeping host `npm start` for local targets, enabling host networking and spiking again, or not containerising the sender.
- Inbound, the working pattern is bridge mode with the server bound to `0.0.0.0` inside the container and published as `127.0.0.1:<p>:<p>`, with the same port on both sides. That supersedes AGENTS.md's "binds to `127.0.0.1` only" and needs a decision (`/lz-adr`).
- Pin the Node image to a patch tag (or a digest) if the container must match a verified Node version.

## Code

Deleted (it lived in the session scratchpad, `spike-net/`). The invocations below are kept for a re-run:

```sh
# capture: raw TCP on host 127.0.0.1:47001, logs bytes, answers 200
node -e "require('net').createServer(s=>s.once('data',d=>{console.log(JSON.stringify(d+''));s.end('HTTP/1.1 200 OK\r\ncontent-length: 0\r\nconnection: close\r\n\r\n')})).listen(47001,'127.0.0.1')"

# sender in a container, using the project's undici (mounted at /node_modules so ESM resolution finds it)
docker run --rm [--network host] -v "$PWD/node_modules:/node_modules:ro" -v "$SPIKE:/s:ro" -w /s node:22-alpine \
  node send.mjs http://127.0.0.1:47001/x      # send.mjs: import { request } from 'undici'; await request(url)
```
