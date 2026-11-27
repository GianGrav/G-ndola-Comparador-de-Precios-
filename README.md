# Góndola

Tracker de precios de supermercados en Argentina. Ver [SPEC.md](SPEC.md).

## Estructura

```
apps/
  api/      Fastify + TypeScript (etapa 2)
  ingest/   Python 3.12: ingesta de SEPA con polars + COPY a Postgres (etapa 1)
  web/      Next.js (etapa 3, todavía no creado)
db/
  init/        SQL que corre al crear el contenedor (extensiones)
  migrations/  esquema (fuente de verdad), aplicado por `gondola-ingest migrar`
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

## Ingesta de SEPA

```sh
cd apps/ingest
uv run gondola-ingest migrar                  # aplica db/migrations
uv run gondola-ingest sepa --dias 7           # baja los últimos 7 días y los carga (zona AMBA)
uv run gondola-ingest archivo sepa_*.zip      # carga ZIPs ya descargados
```

Los ZIP se guardan en `GONDOLA_DATA_DIR` (por defecto `~/gondola-data`). Cada corrida queda en
`ingest_runs` con duración, filas, cambios y archivos omitidos.

El formato real de los archivos y sus rarezas están en
[apps/ingest/docs/sepa-formato.md](apps/ingest/docs/sepa-formato.md).

### Decisiones

- **Solo se guardan cambios.** `precios` tiene una fila por (producto, sucursal, fecha) solo cuando
  el precio aparece, cambia o deja de informarse (precio `NULL`). Entre dos días consecutivos
  cambia ~6% de las filas de AMBA, así que esto reduce el volumen ~15x frente a una fila diaria.
  El precio vigente en una fecha es la última fila con `fecha <= d`; `precio_actual` guarda el
  estado de hoy. La tabla sigue particionada por mes.
- **Zona por coordenadas**, no por localidad (DIA informa "BUENOS AIRES" en todas sus sucursales
  de provincia).
- **Cadena = bandera** (Disco, Jumbo y Vea son el mismo comercio con tres banderas).
- **Solo productos con EAN.** Los códigos internos (~2%) no permiten comparar entre cadenas; se
  cuentan como descartados en `ingest_runs`.
- **Fechas en orden.** El diff contra `precio_actual` exige cargar días en orden ascendente; una
  fecha anterior a la última cargada se rechaza.

## Calidad

```sh
pnpm lint          # eslint + ruff
pnpm format:check  # prettier
pnpm typecheck
pnpm test          # pytest (los tests de integración usan la base <DB>_test)
```
