FROM node:22-bookworm-slim AS frontend
WORKDIR /build/apps/dashboard
COPY apps/dashboard/package*.json ./
RUN npm ci
COPY apps/dashboard/src ./src
COPY apps/dashboard/public ./public
COPY apps/dashboard/auth ./auth
COPY apps/dashboard/backend ./backend
COPY apps/dashboard/server ./server
COPY apps/dashboard/index.html apps/dashboard/tsconfig.json apps/dashboard/vite.config.ts apps/dashboard/build-server.mjs ./
RUN npm run build:hosted && npm run build:server

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY packages/model/pyproject.toml /model/pyproject.toml
COPY packages/model/src /model/src
COPY packages/model/schemas /model/schemas
RUN python3 -m venv /opt/forge && /opt/forge/bin/pip install --no-cache-dir /model && rm -rf /model
COPY --from=frontend /build/apps/dashboard/dist-hosted ./dist-hosted
COPY --from=frontend /build/apps/dashboard/dist-server ./dist-server
COPY apps/dashboard/backend/*.py ./backend/
COPY packages/cli/pyproject.toml /cli/pyproject.toml
COPY packages/cli/src /cli/src
COPY contracts /cli/src/forge_cli/resources/contracts
COPY skills /cli/src/forge_cli/resources/skills
RUN /opt/forge/bin/pip install --no-cache-dir /cli && rm -rf /cli && mkdir -p /data && chown node:node /data
ENV FORGE_DATA_DIR=/data
VOLUME ["/data"]
ENV FORGE_MODEL_PYTHON=/opt/forge/bin/python HOST=0.0.0.0 PORT=4180
USER node
EXPOSE 4180
CMD ["node", "dist-server/server.mjs"]
