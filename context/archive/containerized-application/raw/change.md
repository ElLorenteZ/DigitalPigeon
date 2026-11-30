---
change_id: containerized-application
title: Run the app in a container with MongoDB settings from container variables, version 0.0.1-alfa
status: closed
ticket: null
created: 2026-11-30
updated: 2026-11-30
closed: 2026-11-30
produced-by: lz-change
---

## Intent

containerized-application mongo configuration should be provided through container variables. it's version should be 0.0.1-alfa

## Boundary

**This change covers:**
- A container image for the DigitalPigeon server, run as a service next to `mongo` in `docker-compose.yml`.
- MongoDB connection settings (host, port, user, password, database) supplied to the app container as environment variables. Host and port are currently hardcoded to `127.0.0.1:27017` in `src/core/db-config.ts` and become configurable.
- The application version set to `0.0.1-alfa` (`package.json` currently says `1.0.0`). The spelling `alfa` is the author's and is kept.

**Explicitly not in this change:**
- Publishing the image to a registry or any hosting. The $0, local-only constraint in `context/foundation/infrastructure.md` still holds.
- Making the app or the database reachable from the network. Host ports stay bound to `127.0.0.1` (tokens are stored as sent, PRD A2).
- Removing the `config.json` fallback or the non-container `npm start` / `npm run dev` paths. Whether they stay is a plan decision, not a scope addition.
- App-managed container lifecycle (the app starting/stopping Docker itself). Still deferred per `infrastructure.md`.
- Release automation, tagging, or a changelog for the version.

## Notes

- Inside the container the server must listen on a non-loopback interface for the published `127.0.0.1` host port to reach it; `src/server/main.ts` currently binds `127.0.0.1` and opens Chrome (`DP_OPEN_BROWSER`), and the per-launch token URL has to reach the user some other way.
- The decision in `context/foundation/infrastructure.md` (Node server built from source on the host) changes; it likely needs an update through `lz-infra` or an ADR superseding part of `decisions/0002`.
- Outcome (2026-11-30): closed. `docker compose up -d --build` runs `digital-pigeon:0.0.1-alfa` and Mongo on `127.0.0.1:4380`, with MongoDB settings from `DP_MONGO_HOST`/`DP_MONGO_PORT` and a bookmarkable `DP_TOKEN`, under ADR 0003 (supersedes 0002). 5 of 5 phases verified, the author's Chrome check included. Review verdict merge-with-fixes, every fix applied. `/code-review` findings 5–9 accepted. Nothing is committed yet.
