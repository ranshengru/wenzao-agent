# Multi-stage build: pull Node 22 runtime binary into Python 3.12 slim image
FROM node:22-slim AS node_runtime

FROM python:3.12-slim AS app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    WENZAO_HOST=0.0.0.0 \
    WENZAO_PORT=8765 \
    WENZAO_DATA_DIR=/app/.data/tasks

COPY --from=node_runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node_runtime /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm

WORKDIR /app

COPY requirements.txt requirements-agent.txt ./
RUN pip install --no-cache-dir -r requirements-agent.txt fastmcp

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=dev

COPY geometry ./geometry
COPY wenzao ./wenzao
COPY web ./web
COPY mcp_server ./mcp_server
COPY evidence ./evidence

RUN mkdir -p /app/.data/tasks \
    && useradd --create-home --uid 10001 wenzao \
    && chown -R wenzao:wenzao /app

USER wenzao

EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/api/health', timeout=3)" || exit 1

CMD ["python", "-m", "wenzao"]
