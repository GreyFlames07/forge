# Linux runtime; deployment credentials and project source are supplied at runtime.
FROM node:22-bookworm-slim AS node
FROM python:3.12-slim-bookworm
LABEL com.forge.storage-read-min="1" com.forge.storage-read-max="2" com.forge.storage-write="2" com.forge.recovery-hold="1"
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
    && apt-get update \
    && apt-get install -y --no-install-recommends openssh-server git gh bash ca-certificates util-linux make curl procps tini \
       libasound2 libatk-bridge2.0-0 libatk1.0-0 libatspi2.0-0 libcairo2 libcups2 \
       libdbus-1-3 libdrm2 libgbm1 libglib2.0-0 libnspr4 libnss3 libpango-1.0-0 \
       libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 \
       libxkbcommon0 libxrandr2 fonts-liberation \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 1000 --home-dir /var/lib/forge/home --shell /bin/bash forge \
    && useradd --no-create-home --uid 1001 --home-dir /home/agent --shell /bin/bash forge-agent \
    && passwd -d forge \
    && mkdir -p /run/sshd /var/lib/forge \
    && npm install -g @openai/codex@0.174.0 @anthropic-ai/claude-code@2.1.337
RUN rm -f /etc/ssh/ssh_host_*
COPY requirements.txt /opt/forge/requirements.txt
RUN pip install --no-cache-dir -r /opt/forge/requirements.txt
COPY runtime /opt/forge/runtime/python
ENV PYTHONPATH=/opt/forge/runtime/python PYTHONUNBUFFERED=1
RUN printf '#!/bin/sh\nexec env PYTHONPATH=/opt/forge/runtime/python python -m forge_cli "$@"\n' > /usr/local/bin/forge \
    && printf '#!/bin/sh\nexec env PYTHONPATH=/opt/forge/runtime/python python -m forge_model "$@"\n' > /usr/local/bin/forge-model \
    && chmod 755 /usr/local/bin/forge /usr/local/bin/forge-model
RUN printf '/opt/forge/runtime/python\n' > /usr/local/lib/python3.12/site-packages/forge-runtime.pth
RUN mkdir -p /opt/forge/task-root && mkdir -m 1777 /opt/forge/task-root/tmp
COPY task-runtime-id /opt/forge/task-root/.runtime-id
VOLUME ["/var/lib/forge"]
EXPOSE 2222
ENTRYPOINT ["/usr/bin/tini", "--", "python", "-I", "-m", "forge_cli.cloud_worker"]
