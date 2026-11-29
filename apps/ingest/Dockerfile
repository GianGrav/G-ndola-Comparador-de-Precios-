# Ingesta de Góndola (SEPA + IPC). Se construye desde la raíz del repo:
#   docker build -f apps/ingest/Dockerfile -t gondola-ingest .
# Mantiene la estructura del repo (/app/apps/ingest y /app/db/migrations) porque las
# migraciones se buscan relativas al código.
FROM python:3.12-slim
# tzdata: la hora de la ingesta se programa en hora de Argentina.
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
ENV UV_LINK_MODE=copy UV_COMPILE_BYTECODE=1 GONDOLA_DATA_DIR=/data TZ=America/Argentina/Buenos_Aires
WORKDIR /app/apps/ingest
COPY apps/ingest/pyproject.toml apps/ingest/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY apps/ingest ./
COPY db/migrations /app/db/migrations
RUN uv sync --frozen --no-dev
COPY deploy/cron-ingesta.sh /usr/local/bin/cron-ingesta
RUN chmod +x /usr/local/bin/cron-ingesta
VOLUME /data
# Por defecto queda corriendo y hace la ingesta todos los días a las 11 (hora de Argentina).
CMD ["cron-ingesta"]
