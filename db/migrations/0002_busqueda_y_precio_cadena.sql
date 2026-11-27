-- Búsqueda por nombre tolerante a errores de tipeo, y precios vigentes agregados por cadena.

-- unaccent() no es IMMUTABLE (depende del search_path), así que no se puede indexar directo.
-- Este wrapper fija el diccionario y sí se puede.
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
    AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

-- Texto de búsqueda: nombre + marca (muchas descripciones de SEPA no incluyen la marca).
CREATE OR REPLACE FUNCTION producto_texto_busqueda(nombre text, marca text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$ SELECT f_unaccent(lower(nombre || ' ' || coalesce(marca, ''))) $$;

CREATE INDEX productos_busqueda_trgm_idx
    ON productos USING gin (producto_texto_busqueda(nombre, marca) gin_trgm_ops);

-- Precio vigente de cada producto en cada cadena (agregado sobre sus sucursales).
-- Es la "precio_diario" de la spec reducida al día de hoy: el historial diario se reconstruye
-- a demanda desde `precios` (~40 ms por producto), así no hace falta materializar una fila
-- por producto, cadena y día. La ingesta la refresca al terminar cada corrida.
CREATE MATERIALIZED VIEW precio_cadena_actual AS
SELECT a.producto_id,
       s.cadena_id,
       min(a.precio_lista)                                          AS precio_min,
       max(a.precio_lista)                                          AS precio_max,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY a.precio_lista)::numeric, 2)
                                                                    AS precio_mediana,
       min(coalesce(a.precio_promo1, a.precio_lista))               AS precio_min_promo,
       count(*)::int                                                AS sucursales
FROM precio_actual a
JOIN sucursales s ON s.id = a.sucursal_id
GROUP BY a.producto_id, s.cadena_id;

CREATE UNIQUE INDEX precio_cadena_actual_pk ON precio_cadena_actual (producto_id, cadena_id);
