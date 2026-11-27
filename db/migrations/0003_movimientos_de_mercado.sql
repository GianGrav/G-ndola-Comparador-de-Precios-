-- Movimientos de mercado para el inicio: qué subió, qué bajó, cuánto se movió cada cadena.
--
-- Todas las variaciones se calculan entre "hoy" (último día cargado) y una fecha base
-- (hace 7 o 30 días; si todavía no hay tanta historia, el primer día cargado). La fecha base
-- real queda en la vista para mostrarla tal cual.
--
-- Robustez (ajustada con datos reales):
-- - La variación de un producto es la MEDIANA entre COMERCIOS (no banderas): Carrefour Hiper,
--   Market, Express y Maxi comparten datos, y contarlos como 4 dejaba pasar errores de carga
--   (un pan dulce figuraba +2677% "en 3 cadenas" que eran todas Carrefour).
-- - Los índices promedian logaritmos de las variaciones recortadas a [-50%, +100%]: la mediana
--   daba 0% porque en una semana la mayoría de los productos no cambia de precio.
-- - Los rankings (en la API) exigen 3 comercios y descartan variaciones fuera de [-60%, +150%].

CREATE MATERIALIZED VIEW fechas_mercado AS
WITH f AS (
    SELECT max(fecha) AS hoy, min(fecha) AS inicio
    FROM ingest_runs WHERE fuente = 'sepa' AND estado = 'ok'
)
SELECT hoy,
       greatest(hoy - 7, inicio)  AS base7,
       greatest(hoy - 30, inicio) AS base30
FROM f WHERE hoy IS NOT NULL;

CREATE UNIQUE INDEX fechas_mercado_pk ON fechas_mercado (hoy);

-- Mediana por producto y cadena hoy y en cada fecha base.
CREATE MATERIALIZED VIEW variacion_producto_cadena AS
WITH base AS (
    SELECT 'b7' AS cual, base7 AS dia FROM fechas_mercado
    UNION ALL
    SELECT 'b30', base30 FROM fechas_mercado
),
vigente AS (   -- precio vigente de cada producto en cada sucursal en cada fecha base
    SELECT DISTINCT ON (b.cual, p.producto_id, p.sucursal_id)
           b.cual, p.producto_id, p.sucursal_id, p.precio_lista
    FROM base b
    JOIN precios p ON p.fecha <= b.dia
    ORDER BY b.cual, p.producto_id, p.sucursal_id, p.fecha DESC
),
en_base AS (
    SELECT v.cual, v.producto_id, s.cadena_id,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY v.precio_lista) AS mediana
    FROM vigente v
    JOIN sucursales s ON s.id = v.sucursal_id
    WHERE v.precio_lista IS NOT NULL
    GROUP BY v.cual, v.producto_id, s.cadena_id
)
SELECT pc.producto_id,
       pc.cadena_id,
       c.id_comercio,
       pc.precio_mediana::float8                                       AS mediana_hoy,
       max(eb.mediana) FILTER (WHERE eb.cual = 'b7')::float8           AS mediana_b7,
       max(eb.mediana) FILTER (WHERE eb.cual = 'b30')::float8          AS mediana_b30
FROM precio_cadena_actual pc
JOIN cadenas c ON c.id = pc.cadena_id
LEFT JOIN en_base eb ON eb.producto_id = pc.producto_id AND eb.cadena_id = pc.cadena_id
GROUP BY pc.producto_id, pc.cadena_id, c.id_comercio, pc.precio_mediana;

CREATE UNIQUE INDEX variacion_producto_cadena_pk
    ON variacion_producto_cadena (producto_id, cadena_id);

-- log(1 + variación) recortado: base de los índices (promedio geométrico robusto).
CREATE OR REPLACE FUNCTION log_variacion(hoy float8, base float8) RETURNS float8
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$ SELECT ln(greatest(least(hoy / base, 2.0), 0.5)) WHERE base > 0 $$;

-- Por producto: mediana entre comercios (cada comercio = promedio de sus banderas).
CREATE MATERIALIZED VIEW variacion_producto AS
WITH por_comercio AS (
    SELECT producto_id, id_comercio,
           avg(mediana_hoy / mediana_b7 - 1)  FILTER (WHERE mediana_b7 > 0)  AS v7,
           avg(mediana_hoy / mediana_b30 - 1) FILTER (WHERE mediana_b30 > 0) AS v30,
           min(mediana_hoy)                                                  AS desde
    FROM variacion_producto_cadena
    GROUP BY producto_id, id_comercio
)
SELECT producto_id,
       count(v7)::int                                         AS comercios_7d,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY v7)        AS var_7d,
       count(v30)::int                                        AS comercios_30d,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY v30)       AS var_30d,
       min(desde)                                             AS precio_desde,
       count(*)::int                                          AS comercios
FROM por_comercio
GROUP BY producto_id;

CREATE UNIQUE INDEX variacion_producto_pk ON variacion_producto (producto_id);
CREATE INDEX variacion_producto_7d_idx ON variacion_producto (var_7d) WHERE comercios_7d >= 3;
CREATE INDEX variacion_producto_30d_idx ON variacion_producto (var_30d) WHERE comercios_30d >= 3;

-- Por cadena: índice (promedio geométrico recortado) de sus productos con base.
CREATE MATERIALIZED VIEW variacion_cadena AS
SELECT cadena_id,
       count(mediana_b7)::int                                              AS productos_7d,
       exp(avg(log_variacion(mediana_hoy, mediana_b7))) - 1                AS var_7d,
       avg((mediana_hoy > mediana_b7)::int)                                AS pct_subieron_7d,
       avg((mediana_hoy < mediana_b7)::int)                                AS pct_bajaron_7d,
       count(mediana_b30)::int                                             AS productos_30d,
       exp(avg(log_variacion(mediana_hoy, mediana_b30))) - 1               AS var_30d
FROM variacion_producto_cadena
GROUP BY cadena_id;

CREATE UNIQUE INDEX variacion_cadena_pk ON variacion_cadena (cadena_id);

-- Resumen del día (una fila).
CREATE MATERIALIZED VIEW resumen_mercado AS
WITH f AS (SELECT * FROM fechas_mercado),
cambios_hoy AS (   -- cada cambio de hoy contra el precio anterior de esa sucursal
    SELECT p.precio_lista AS hoy, ant.precio_lista AS antes
    FROM precios p
    CROSS JOIN f
    CROSS JOIN LATERAL (
        SELECT a.precio_lista FROM precios a
        WHERE a.producto_id = p.producto_id AND a.sucursal_id = p.sucursal_id
          AND a.fecha < p.fecha
        ORDER BY a.fecha DESC LIMIT 1
    ) ant
    WHERE p.fecha = f.hoy AND p.precio_lista IS NOT NULL AND ant.precio_lista IS NOT NULL
)
SELECT f.hoy, f.base7, f.base30,
       (SELECT count(*) FROM precio_actual)::int                       AS precios,
       (SELECT count(DISTINCT producto_id) FROM precio_actual)::int    AS productos,
       (SELECT count(*) FROM sucursales WHERE ultima_fecha >= f.hoy - 3)::int AS sucursales,
       (SELECT count(DISTINCT cadena_id) FROM precio_cadena_actual)::int AS cadenas,
       (SELECT count(*) FROM cambios_hoy WHERE hoy > antes)::int       AS subas_hoy,
       (SELECT count(*) FROM cambios_hoy WHERE hoy < antes)::int       AS bajas_hoy,
       -- Índice general: promedio geométrico recortado sobre productos en 3+ comercios.
       (SELECT exp(avg(ln(greatest(least(1 + var_7d, 2.0), 0.5)))) - 1
          FROM variacion_producto WHERE comercios_7d >= 3)             AS indice_7d,
       (SELECT count(*) FROM variacion_producto WHERE comercios_7d >= 3)::int AS productos_indice_7d,
       (SELECT avg((var_7d > 0)::int) FROM variacion_producto WHERE comercios_7d >= 3)
                                                                       AS pct_subieron_7d,
       (SELECT avg((var_7d < 0)::int) FROM variacion_producto WHERE comercios_7d >= 3)
                                                                       AS pct_bajaron_7d,
       (SELECT exp(avg(ln(greatest(least(1 + var_30d, 2.0), 0.5)))) - 1
          FROM variacion_producto WHERE comercios_30d >= 3)            AS indice_30d
FROM f;

CREATE UNIQUE INDEX resumen_mercado_pk ON resumen_mercado (hoy);
