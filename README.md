# Góndola

Tracker de precios de supermercados en Argentina. Ver [SPEC.md](SPEC.md).

## Estructura

```
apps/
  api/      Fastify + TypeScript (etapa 2)
  ingest/   Python 3.12: ingesta de SEPA con polars + COPY a Postgres (etapa 1)
  web/      Next.js (etapa 3, todavía no creado)
db/init/    SQL que corre al crear el contenedor (extensiones)
```

## Requisitos

- Node 24+ (LTS 26) + pnpm 10 (`npm i -g pnpm@10`)
- Python 3.12 + [uv](https://docs.astral.sh/uv/)
- Docker Desktop

## Arranque local

```sh
cp .env.example .env
pnpm install
pnpm db:up                         # Postgres 16 + PostGIS + pg_trgm
(cd apps/ingest && uv sync)
pnpm --filter @gondola/api dev     # http://localhost:3001/health
```

## Calidad

```sh
pnpm lint          # eslint + ruff
pnpm format:check  # prettier
pnpm typecheck
pnpm test          # pytest
```
