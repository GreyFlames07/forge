# Linux runtime; deployment credentials and project source are supplied at runtime.
FROM node:22-bookworm-slim AS node
FROM python:3.12-slim-bookworm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && apt-get update \
    && apt-get install -y --no-install-recommends openssh-server git gh bash ca-certificates util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 1000 --home-dir /var/lib/forge/home --shell /bin/bash forge \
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
VOLUME ["/var/lib/forge"]
EXPOSE 2222
ENTRYPOINT ["python", "-m", "forge_cli.cloud_worker"]
