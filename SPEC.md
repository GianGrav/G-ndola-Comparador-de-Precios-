# Góndola — Tracker de precios de supermercados

> Nombre provisorio. Proyecto de portfolio que combina ingeniería de datos, backend y frontend.
> Este documento es la especificación de partida para construirlo con Claude Code.

## 1. Qué es

Una web que sigue la evolución de precios de supermercados en Argentina. El usuario busca un producto, ve su historial, compara cadenas cercanas y arma su propia canasta para saber cuánto le sube a él, no al promedio.

**Objetivo del proyecto:** que en una entrevista muestre ETL real, modelado de datos con volumen, una API bien diseñada y un frontend con identidad propia.

## 2. Fuentes de datos

| Fuente                                                    | Qué aporta                                                         | Cómo                                                                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SEPA / Precios Claros** (datos.gob.ar)                  | Precios diarios oficiales de ~3.600 sucursales, con EAN y sucursal | Descarga diaria del ZIP de "Precios SEPA Minoristas". Es pesado (varios GB): filtrar al ingerir por provincia/zona (empezar con Buenos Aires / La Plata) |
| **Tiendas online** (Carrefour, Jumbo, Disco, Vea, Día)    | Precio online, promos, imágenes de producto                        | Varias corren sobre VTEX y exponen endpoints de catálogo públicos. **Verificar cada una antes de implementar** y respetar robots/rate limit              |
| **INDEC – IPC** (API de series de tiempo de datos.gob.ar) | Inflación oficial para comparar contra "tu canasta"                | Request mensual                                                                                                                                          |

Arrancar solo con SEPA. El scraping online va en una etapa posterior.

## 3. Stack

- **Monorepo** con pnpm workspaces
- **`apps/ingest`**: Python 3.12, `httpx`, `polars` para procesar los CSV de SEPA (rápido con volumen), `psycopg` para el COPY a Postgres
- **`apps/api`**: Node + TypeScript, Fastify, Drizzle ORM, Zod para validar
- **`apps/web`**: Next.js (App Router) + TypeScript, Tailwind, Framer Motion, una librería de gráficos liviana (visx o Recharts con estilo propio)
- **DB**: PostgreSQL 16 con `pg_trgm` (búsqueda por nombre) y PostGIS o cálculo simple de distancia para sucursales cercanas
- **Infra**: Docker Compose en local. Deploy: web en Vercel, API + Postgres en Railway/Fly/Neon, ingesta como cron (GitHub Actions o worker programado)

## 4. Modelo de datos (inicial)

```
cadenas          (id, nombre, slug, logo_url)
sucursales       (id, cadena_id, nombre, direccion, localidad, provincia, lat, lng)
productos        (id, ean UNIQUE, nombre, marca, presentacion, categoria, imagen_url)
precios          (producto_id, sucursal_id, fecha, precio_lista, precio_promo, promo_desc)
                 PK (producto_id, sucursal_id, fecha) — particionada por mes
precio_diario    (vista materializada: producto_id, cadena_id, fecha, min, max, mediana)
canastas         (id, usuario_id, nombre, created_at)
canasta_items    (canasta_id, producto_id, cantidad)
alertas          (id, usuario_id, producto_id, tipo, umbral, activa)   — etapa 5
ingest_runs      (id, fuente, fecha, filas, estado, error, duracion_ms)
```

Claves: EAN como identidad del producto entre cadenas, particionar `precios` desde el día 1, y registrar cada corrida en `ingest_runs` (sirve para mostrar observabilidad).

## 5. Funcionalidades del MVP

1. **Búsqueda** de producto por nombre o EAN (con tolerancia a errores de tipeo)
2. **Ficha de producto**: precio actual por cadena, historial en gráfico, variación 7/30/90 días
3. **Comparador** de cadenas cercanas (por ubicación o localidad elegida)
4. **Mi canasta**: armás una lista y ves cuánto cuesta en cada cadena y cuánto subió en el mes
5. **"Tu inflación vs la oficial"**: variación de tu canasta contra el IPC del INDEC

Fuera del MVP: alertas por mail/WhatsApp, cuentas con login social, app móvil.

## 6. Endpoints de la API

```
GET  /productos?q=&ean=&page=
GET  /productos/:id
GET  /productos/:id/historial?desde=&hasta=&cadena=
GET  /sucursales/cercanas?lat=&lng=&radio=
GET  /comparar?productos=ids&sucursales=ids
POST /canastas            GET /canastas/:id
POST /canastas/:id/items  GET /canastas/:id/evolucion
GET  /ipc?desde=&hasta=
GET  /health  (incluye última corrida de ingesta)
```

## 7. Dirección visual

**Referencia:** Apple (Wallet, Stocks, Weather en iOS, y apple.com en las páginas de producto). Glassmorphism usado con criterio, no en todo.

### Lo que sí

- **Vidrio real**: paneles con `backdrop-filter: blur(24–40px) saturate(180%)`, fondo translúcido (blanco ~55% en light, gris carbón ~45% en dark), borde interno de 1px semitransparente y un highlight superior sutil. Sumar un grano/ruido muy leve para que no parezca plástico
- **Fondo con contenido detrás del vidrio**: si no hay nada detrás, el vidrio no se nota. Usar formas suaves y desenfocadas en tonos cálidos neutros (arena, piedra, un toque de celeste) que se muevan muy lento
- **Números como protagonistas**: precios grandes, peso fuerte, `font-variant-numeric: tabular-nums`. Las cifras animan al cambiar (count-up con spring)
- **Tipografía**: stack de sistema (`-apple-system, "SF Pro Display", "Segoe UI Variable", system-ui`) con tracking negativo en títulos grandes. Una mono fina para EAN y datos técnicos
- **Color con significado**: casi monocromo, y color solo para datos: verde para bajas, rojo para subas, un acento único para la interacción
- **Componentes de iOS**: segmented control para 7D/30D/90D/1A, sheets que suben desde abajo para la ficha de producto, tab bar flotante en mobile, gráfico estilo Stocks con scrub (arrastrás y ves el precio de ese día)
- **Movimiento**: springs (Framer Motion), transiciones compartidas entre lista y ficha, nada de fade genérico. Respetar `prefers-reduced-motion`
- **Light y dark** desde el principio

### Lo que no (lo que delata "hecho con IA")

- Gradientes violeta/azul o fondos con glow neón
- Grillas de tarjetas todas iguales con ícono + título + texto, o bento genérico
- Emojis como íconos. Usar un set coherente (SF Symbols como referencia; en web, Phosphor o Lucide con trazo fino y ajustado)
- Hero con "Descubrí el poder de…" y dos botones
- Sombras pesadas, bordes redondeados todos iguales, Inter en todo
- Vidrio sobre fondo plano blanco

### Pantallas clave

1. **Home**: una cifra enorme ("Tu canasta hoy: $ 84.320") con variación del mes, búsqueda prominente estilo Spotlight, y debajo los productos que más subieron/bajaron
2. **Ficha de producto** (sheet): precio por cadena ordenado, gráfico con scrub, mapa chico de sucursales
3. **Mi canasta**: lista editable con swipe, total por cadena, comparación con IPC
4. **Estado de datos**: última actualización y corridas de ingesta (guiño técnico para el portfolio)

## 8. Etapas

- [ ] **0. Setup**: monorepo, Docker Compose con Postgres, lint/format, CI básico
- [ ] **1. Ingesta SEPA**: descarga, descompresión, filtro por zona, normalización, carga con COPY, upsert de productos y sucursales, registro en `ingest_runs`. Tests con un ZIP de muestra chico
- [ ] **2. API**: endpoints de productos, historial y sucursales; búsqueda con `pg_trgm`; vista materializada `precio_diario`
- [ ] **3. Frontend base**: sistema de diseño (tokens, vidrio, tipografía, componentes) antes de las pantallas; después búsqueda y ficha de producto
- [ ] **4. Canasta + IPC**: canastas (primero sin login, guardadas por ID/localStorage), evolución y comparación con INDEC
- [ ] **5. Extras**: scraping VTEX, alertas, login, deploy público con dominio
- [ ] **6. Portfolio**: README con arquitectura, capturas, decisiones técnicas y métricas (filas por día, tiempo de ingesta, latencia de API)

## 9. Para arrancar en Claude Code

Abrí Claude Code en esta carpeta y pedile:

> Leé SPEC.md. Arrancá por la etapa 0 y la 1: armá el monorepo, Docker Compose con Postgres y el script de ingesta de SEPA. Antes de escribir el parser, descargá un ZIP real de SEPA, inspeccioná la estructura de los archivos y confirmame los campos. Trabajá por etapas y frená al terminar cada una para que revise.
