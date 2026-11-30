---
change_id: containerized-application
produced-by: lz-frame
confidence: medium
verdict: reframed
updated: 2026-11-30
---

# Frame: running DigitalPigeon in a container

## Reported observation

No problem was observed. The input is a design request: "containerized-application mongo configuration should be provided through container variables. it's version should be 0.0.1-alfa" (`change.md`, Intent).

## Initial framing (preserved)

- **Stated cause or approach:** Run the app in a container. Supply the MongoDB configuration as container variables.
- **Proposed direction:** Container variables for Mongo settings. Version `0.0.1-alfa`.
- **Stated certainty:** Stated as a direction, with no motivation given. In the frame questions the author chose three goals at once: no Node on the machine, one command starts everything, and a versioned image.

## Where this could originate

The design is shaped by these axes. Each one changes what "containerized" has to deliver.

1. **Goal of the container.** What it must give that `npm start` on the host does not.
2. **What a sent request reaches.** Targets on the author's machine (`127.0.0.1`, `localhost`) and VPN-only hosts.
3. **Access boundary.** The bind address, `Host`/`Origin` checks and the per-launch token (ADR 0002).
4. **Opening the app.** How the browser gets in after the container starts.
5. **Source of the Mongo settings.** Environment variables versus `config.json`. ← initial framing

## Hypothesis investigation

| Hypothesis | Evidence | Verdict |
|---|---|---|
| The work is mainly Mongo config from env vars | Host and port are constants (`src/core/db-config.ts:24-25`). User, password and database are already env-driven (`db-config.ts:42-46`). Making them configurable is a small edit. | WEAK as the centre of the change: necessary, small |
| A container meets the stated goals | Removes Node from the host, which A6 currently requires (`prd.md:117`) and which the infra risk register lists as "Node.js … updates fall behind". Compose already runs Mongo (`docker-compose.yml`), so one command is reachable. Nothing reads the version (`research.md` Q4), so a version stamped on an image is new behaviour. | STRONG: the framing's direction holds |
| Request targets keep their meaning | Author: local and VPN APIs are "Common, same URLs". From a default bridge container, `127.0.0.1` is the container (`research.md`, Surprise 1). Sending is from the server process through `undici` (ADR 0002 "Exact bytes"). The PRD names reaching `localhost` and VPN-only APIs as a reason the app runs locally (`prd.md:58`). Docker Desktop 4.46.0, engine 28.4.0, linux/arm64 is installed. Whether its host-networking mode makes container `127.0.0.1` reach macOS-host services, and whether VPN routes are reachable, was not verified. | STRONG as a hard constraint. Whether it can be met is UNVERIFIED. |
| The access boundary survives as written | `http.ts:199` binds `127.0.0.1`. AGENTS.md and ADR 0002 forbid any other bind. The `Host`/Origin/cookie checks tie to the listened port (`http.ts:102-103`, `:155`). | STRONG: needs a superseding decision |
| Opening the app stays as today | Author: "Stable bookmark". Today a new 32-byte token is generated each launch (`main.ts:94`) and delivered through stdout and Chrome (`main.ts:119-122`). A stable URL with no token removes the check ADR 0002 names as the replacement for Electron's sandbox. A stable token stored somewhere changes its threat model. | STRONG: conflicts with ADR 0002 |

## Decisive signals

- The author's "Common, same URLs" makes target reachability a requirement, not a side effect. A container that sends `http://127.0.0.1:8080` to itself breaks the product's core promise that what is recorded is what went to the intended host.
- "Stable bookmark" and the per-launch token from ADR 0002 cannot both hold unchanged.
- "Keep both" means host `npm start`, e2e (`e2e/support.ts:94`) and integration setup (`test-support/mongo-global-setup.ts:43`) stay. Container configuration must not break the host path.
- Prior art: app-managed container lifecycle was rejected (`context/archive/send-and-record/record.md:67`). Running the app under Compose does not conflict with that, because Compose starts the container, not the app.

## The problem to plan around

> **Ship DigitalPigeon `0.0.1-alfa` as a Docker image that `docker compose up` starts with Mongo, needs no Node on the host and is configured by container variables, while requests to `127.0.0.1` and VPN-only targets still reach what they reach from the host, and access stays protected as ADR 0002 requires, through a URL that can be bookmarked.**

The initial framing was right that the app belongs in a container, and the Mongo-from-env part is correct but small. The work that decides whether the change succeeds is elsewhere. Sends must still reach the same targets, and the binding, token and bookmark rules must be revised without opening the server to other pages or machines.

## Confidence: MEDIUM

Planning needs one fact first: on Docker Desktop 4.46.0 on this Mac, whether a container (host networking or another mode) can send to a service on macOS `127.0.0.1` with the URL unchanged, and to a VPN-only host. The cheapest check is a spike: one throwaway container with `undici` sending to a capture server on host `127.0.0.1`, and to one VPN-only address if one is reachable. Apply the standing rule "Probe what undici does before a plan relies on it". If neither works, the container cannot meet "Common, same URLs", and the author must choose between that requirement and the container.

## What this changes for the plan

The plan must settle target reachability (after the spike) and record a decision superseding ADR 0002's bind and token rules before building the image. Mongo variables and the version are then mechanical.
