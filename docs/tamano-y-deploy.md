# Tamaño de la base y plan de deploy

Medido el 28/11/2026 con 7 días de SEPA de AMBA (21 al 27 de noviembre).

## Dónde está el peso

| Tabla                      |     Tamaño | Qué guarda                                          |
| -------------------------- | ---------: | --------------------------------------------------- |
| `precios` (partición nov.) |    1,18 GB | 10,9 M filas: solo los cambios, ~109 bytes por fila |
| `precio_actual`            |    0,89 GB | 7,9 M filas: el precio vigente en cada sucursal     |
| `productos`                |      51 MB | 65 mil productos con precio                         |
| Vistas materializadas      |     ~50 MB | precio por cadena, variaciones, dudosos             |
| **Total**                  | **2,2 GB** |                                                     |

El primer día carga todo (7,6 M filas); después entran ~540 mil cambios por día en promedio
(entre 170 mil un domingo y 1 M un lunes con aumentos).

**Proyección:** ~540 mil filas × 365 días × 109 bytes ≈ **21 GB por año** en `precios`, más
`precio_actual`, que no crece (se reemplaza). Los ZIP de SEPA pesan ~330 MB por día: la corrida
diaria (`gondola-ingest diaria`) deja solo los últimos 7 (~2,3 GB).

## Cómo achicarla (en orden de impacto, sin perder lo que muestra la app)

1. **Detalle por sucursal solo de los últimos 90 días.** Lo que la app usa de más atrás es la
   serie por cadena (gráficos de 1 año, variación a 90 días, canasta vs. IPC). Una tabla
   `precio_cadena_dia` con la mediana por producto, cadena y día _solo cuando cambia_ pesa ~20
   veces menos que el detalle por sucursal. Con una partición mensual, borrar lo viejo es un
   `DROP TABLE` instantáneo. Estimado: la base se estabiliza en **~5 a 6 GB**.
2. **Precios como enteros en centavos** (`int4`, 4 bytes) en vez de `numeric(12,2)` (8 a 10),
   y las leyendas de promo en una tabla aparte (se repiten muchísimo). Estimado: −30 a −40 % por
   fila.
3. **Comprimir lo histórico** si se mantiene completo: una extensión de compresión por columnas
   (TimescaleDB) o exportar los meses cerrados a Parquet, consultables con DuckDB.

Con 1 y 2 juntos, un año entero entra en menos de 8 GB.

## Dónde hospedarla

- **Postgres gestionado gratuito** (Neon, Supabase y similares): los planes gratis suelen ir de
  0,5 a 1 GB. Con los datos de hoy no alcanza; alcanzaría solo con la opción 1 aplicada y una
  zona chica.
- **Un servidor virtual chico** (2 GB de RAM, 40 GB de disco) con Docker: entra la base, la API
  y la ingesta diaria (`scripts/ingesta-diaria.ps1` tiene su equivalente directo en cron). Es lo
  más barato para este volumen y no limita el tamaño.
- **La web** (Next.js) puede ir aparte en un hosting de front con plan gratuito, apuntando a la
  API por `NEXT_PUBLIC_API_URL`.

Recomendación: servidor virtual para base + API + ingesta, la web en un hosting de front, y
aplicar la opción 1 antes de llegar a los 3 meses de datos.
