# DigitalPigeon

Local, single-user HTTP client with an immutable call history.

## Run

Requires Docker. Copy `.env.example` to `.env` and set `MONGO_ROOT_PASSWORD` and `DP_TOKEN`
(`openssl rand -hex 32`), then:

```sh
docker compose up -d --build
```

This starts MongoDB and the app (`digital-pigeon:0.0.1-alfa`) on `127.0.0.1:4380`. Bookmark
`http://127.0.0.1:4380/?token=<DP_TOKEN>`. Use `127.0.0.1`, not `localhost`: the server refuses
any other address. Without `DP_TOKEN` the app still starts, and its login URL, with a random
token, is in `docker compose logs app`.

The container cannot reach APIs running on this machine (`http://127.0.0.1:…`,
`http://localhost:…`). For those, run the app on the host, which needs Node 22:

```sh
DP_PORT=4381 npm start
```

Plain `npm start` fails with "Port 4380 is in use" while the container runs; stop it with
`docker compose stop app`, or use another port as above. Both share the same history.

For development and tests, `docker compose up -d mongo` starts only the database. The commands
are listed in `AGENTS.md`.

## Publish the image

The workflow **Publish Docker image** (Actions → Run workflow) builds a branch and pushes
`lorentez/digitalpigeon:<tag>` for linux/amd64 and linux/arm64. Inputs: `tag` and `branch`.
It needs the repository secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` (a Docker Hub
access token with Read & Write scope). The image holds no secrets; pass the Mongo credentials
and `DP_TOKEN` when running it.
