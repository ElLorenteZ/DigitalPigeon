# DigitalPigeon server image (ADR 0003). Built locally by `docker compose up -d --build`, or published to Docker Hub
# as lorentez/digitalpigeon:<tag> by .github/workflows/docker-publish.yml (linux/amd64 and linux/arm64).
# Node is pinned to the patch AGENTS.md was verified on (v22.22.2).

# The build stage runs on the builder's own platform: dist/ is plain JS and CSS, the same for every target, so a
# multi-platform build compiles once instead of under emulation.
FROM --platform=$BUILDPLATFORM node:22.22.2-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22.22.2-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# The server bundle keeps mongodb, undici, fast-xml-parser and zod external (vite.server.config.mts), so production
# dependencies are installed; dist/server and dist/ui stay siblings (src/server/main.ts serves ../ui).
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
# Inside the container the server must listen on all interfaces to be reachable through the published port; compose
# publishes it on 127.0.0.1 only. No browser to open. Host port and container port must stay equal (Host check).
ENV DP_BIND_HOST=0.0.0.0 DP_OPEN_BROWSER=0 DP_PORT=4380
EXPOSE 4380
CMD ["node", "dist/server/main.mjs"]
