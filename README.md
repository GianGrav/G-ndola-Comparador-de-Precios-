# Góndola

Tracker de precios de supermercados en Argentina. Ver [SPEC.md](SPEC.md).

## Estructura

```
apps/
  api/      Fastify + TypeScript (etapa 2)
  ingest/   Python 3.12: ingesta de SEPA con polars + COPY a Postgres (etapa 1)
  web/      Next.js (App Router) + Tailwind 4 + Motion (etapa 3)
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
pnpm --filter @gondola/web dev     # http://localhost:3000 (sistema de diseño en /diseno)
```

## Web

Referencia visual: Wallet, Stocks y Weather de iOS. El sistema de diseño está en
[`globals.css`](apps/web/src/app/globals.css) (tokens) y
[`components/ui`](apps/web/src/components/ui), con un catálogo vivo en `/diseno`.

- **Vidrio con algo detrás**: `backdrop-filter` blur + saturate, borde interno, highlight y grano,
  sobre formas desenfocadas en arena, piedra y celeste que derivan lento.
- **Números protagonistas**: tabulares, con count-up por spring al cambiar.
- **Color solo para datos**: verde baja, rojo sube, un único acento para la interacción.
- **Light y dark** siguiendo al sistema, sin parpadeo (script antes del primer pintado).
- **Ficha de producto como sheet** (ruta interceptada): se abre desde la búsqueda sin perder el
  contexto, y por URL directa es una página completa. Gráfico estilo Stocks con scrub.
- **Movimiento con springs** y respeto por `prefers-reduced-motion`.

## Deploy

Web en Vercel; API, base e ingesta diaria en un servidor con Docker
(`docker-compose.prod.yml`, HTTPS con Caddy). Paso a paso en [docs/deploy.md](docs/deploy.md).

## Ingesta de SEPA

```sh
cd apps/ingest
uv run gondola-ingest migrar                  # aplica db/migrations
uv run gondola-ingest sepa --dias 7           # baja los últimos 7 días y los carga (zona AMBA)
uv run gondola-ingest archivo sepa_*.zip      # carga ZIPs ya descargados
uv run gondola-ingest ipc                     # IPC del INDEC (mensual; se corrige solo si hay revisiones)
uv run gondola-ingest diaria                  # lo de todos los días: SEPA (3 días) + IPC + borra ZIPs viejos
```

### Ingesta automática (Windows)

`scripts/ingesta-diaria.ps1` espera a Docker, levanta la base y corre `gondola-ingest diaria`
(logs en `logs/`). Para que corra sola todos los días a las 11:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/programar-ingesta.ps1
```

Si la compu está apagada a esa hora, corre al prenderla; como baja los últimos 3 días y saltea
los ya cargados, se pone al día sola. Tamaño de la base y opciones de deploy:
[docs/tamano-y-deploy.md](docs/tamano-y-deploy.md).

Después de cada carga de SEPA se refrescan las vistas materializadas (precio por cadena,
variaciones de mercado y resumen del día): ~90 s en AMBA.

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

## API

Fastify + Zod (validación de entrada y salida) + Drizzle (solo tipado: el esquema lo definen las
migraciones SQL).

| Endpoint                                                | Qué devuelve                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /health`                                           | Estado de la base y última corrida de ingesta                            |
| `GET /productos?q=&ean=&page=`                          | Búsqueda por nombre o marca (tolera errores de tipeo) o por EAN          |
| `GET /productos?categoria=&subcategoria=&marca=&orden=` | Explorar una categoría; `orden=cadenas\|precio\|unidad` (por kilo/litro) |
| `GET /categorias` · `GET /categorias/:slug`             | Categorías; el detalle trae subcategorías y marcas con productos         |
| `GET /productos/:id`                                    | Precio actual por cadena (mín, máx, mediana) y variación 7/30/90 días    |
| `GET /productos/:id/alternativas`                       | Parecidos de la misma subcategoría más baratos por kilo o litro          |
| `GET /productos/:id/historial?desde=&hasta=&cadena=`    | Serie diaria por cadena (máx. 400 días, por defecto 90)                  |
| `GET /sucursales/cercanas?lat=&lng=&radio=`             | Sucursales dentro del radio (m), ordenadas por distancia                 |
| `GET /comparar?productos=ids&sucursales=ids`            | Matriz de precios vigentes y total por sucursal, con faltantes           |
| `GET /mercado?periodo=7\|30&tipo=consumo\|todos`        | Resumen del día, índice general, más subieron/bajaron, por cadena        |
| `POST /canastas` · `GET` · `PATCH /canastas/:id`        | Crear, leer y renombrar una canasta (sin login: el id es la llave)       |
| `POST /canastas/:id/items` · `DELETE …/items/:id`       | Agregar o cambiar cantidad, quitar (`DELETE …/items` vacía)              |
| `GET /canastas/:id/cerca?lat=&lng=&radio=`              | Total de la canasta en cada sucursal cercana, con sus precios            |
| `GET /canastas/:id/alternativas`                        | La mejor alternativa por kilo de cada producto                           |
| `GET /mercado/categorias?periodo=7\|30`                 | Índice del súper y de cada categoría                                     |
| `GET /canastas/:id/evolucion?dias=`                     | Serie del total y comparación con el IPC                                 |
| `GET /ipc?desde=&hasta=&series=`                        | IPC GBA general y alimentos, con variación mensual e interanual          |

### Decisiones

- **Búsqueda con `pg_trgm`** sobre `nombre + marca` sin tildes (`word_similarity` con umbral 0.5).
  Una búsqueda de solo dígitos se trata como EAN.
- **Sin tabla diaria de agregados.** La `precio_diario` de la spec quedó reducida a la vista
  materializada `precio_cadena_actual` (precio de hoy por producto y cadena). El historial diario se
  reconstruye a demanda desde `precios` cruzando los tramos de cada sucursal con los días pedidos.
  Materializar una fila por producto, cadena y día serían ~55 M filas/año en AMBA.
- **Tolerancia de 3 días.** Si un comercio falta en SEPA algún día, su último precio sigue contando
  hasta 3 días; después la cadena desaparece del gráfico.
- **Variación por cadena.** La variación de un producto es el promedio de la variación de la
  mediana de cada cadena, para que no domine la cadena con más sucursales.
- **Movimientos de mercado robustos** (inicio): mediana entre _comercios_ (las banderas de
  Carrefour comparten datos y cuentan una vez), 3+ comercios para entrar al ranking, variaciones
  fuera de [−60 %, +150 %] descartadas como errores de carga e índices como promedio geométrico
  recortado (la mediana daba 0 %: en pocos días casi ningún precio cambia).
- **Categorías derivadas del nombre.** SEPA no trae categorías: `categorizar()` (migración 0005) las
  asigna con palabras clave en un orden pensado con datos reales ("yerba mate pomelo" es
  Almacén, "Coca Cola LAT" es Bebidas). El inicio muestra por defecto solo categorías de súper (sin
  celulares ni heladeras) y `/categoria/:slug` permite explorar sin escribir. ~45 % queda en
  "Otros" (nombres muy abreviados); se reduce sumando palabras a las reglas.
- **Subcategorías y categorías fuera del súper** (migración 0006). Con datos reales, "Otros" era sobre
  todo ropa, libros, juguetes y ferretería (Carrefour y Coto informan todo su catálogo): se
  sumaron esas categorías y "Otros" bajó del 45 % al 25 %. Cada categoría tiene subcategorías
  (`subcategorizar()`), y un trigger en `productos` completa categoría y subcategoría al insertar, así
  la ingesta no necesita saber nada.
- **Precios dudosos** (migración 0007). Un precio de cadena es dudoso si el producto lo venden
  3+ cadenas y cobra menos de la mitad o más del doble de la mediana de las demás (con datos
  reales: ~200 de 177 mil, como un queso a $0,01). La ficha lo muestra tachado y marcado; no
  cuenta para "más barato", la canasta ni las alternativas. En "Cerca tuyo" se aplica la misma
  regla por sucursal, y el "desde" de los listados ignora sucursales por debajo de la mitad de
  la mediana de su cadena.
- **Sin repetidos al listar.** Mismo nombre y presentación con distinto EAN (cada cadena carga el
  suyo) se muestran una vez, la versión que venden más cadenas.
- **Alternativas "más barato por kilo".** Misma subcategoría, misma primera palabra o nombre
  parecido (`pg_trgm`), presentación entre la mitad y el doble, 2+ cadenas y al menos 5 % más
  barato por kilo o litro.
- **Canasta en el navegador.** La canasta trae el precio de cada producto en cada cadena; los
  totales por cadena, la vista "con los precios de X" y la mejor combinación de dos cadenas
  (cada producto en la más barata de las dos) se calculan en el cliente sin ida y vuelta.
- **Canasta: precio típico.** Cada producto vale la mediana entre cadenas de la mediana de cada
  una. La evolución usa solo productos con precio al principio y al final del período, para medir
  precios y no altas o bajas de productos.
- **Tu inflación vs. la oficial, proporcional.** El IPC es mensual y la canasta tiene los días que
  haya de datos: la variación mensual del último IPC se lleva a esos días, `(1 + m)^(d/30,44) − 1`,
  y la pantalla lo dice. Con un mes completo de precios se puede comparar mes contra mes.

### Latencia (datos reales de AMBA, 7,9 M precios vigentes, local)

| Endpoint                   |   p50 |   p95 |
| -------------------------- | ----: | ----: |
| Búsqueda por nombre        | 26 ms | 29 ms |
| Búsqueda por EAN           |  7 ms |  7 ms |
| Ficha de producto          | 14 ms | 15 ms |
| Historial 90 días          | 37 ms | 39 ms |
| Sucursales cercanas (2 km) |  5 ms |  5 ms |
| Comparar 10 × 10           |  4 ms | 14 ms |

## Calidad

```sh
pnpm lint          # eslint + ruff
pnpm format:check  # prettier
pnpm typecheck
pnpm test          # pytest + vitest (usan las bases <DB>_test y <DB>_test_api)
```
