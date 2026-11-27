-- Esquema inicial: cadenas, sucursales, productos, precios e ingest_runs.
--
-- `precios` guarda SOLO los días en que el precio de un producto en una sucursal cambia
-- (alta, cambio de precio o promo, o baja). Medido sobre AMBA: entre dos días consecutivos
-- cambia ~6% de las filas, así que esto reduce el volumen ~15x frente a una fila diaria.
-- El precio vigente en una fecha d es la última fila con fecha <= d.
-- `precio_actual` mantiene el estado vigente para no tener que reconstruirlo.

-- También están en db/init (Docker), pero se repiten para que la migración sirva en cualquier
-- Postgres (Neon, Railway, la base de tests).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE cadenas (
    id            serial PRIMARY KEY,
    id_comercio   integer NOT NULL,
    id_bandera    integer NOT NULL,
    nombre        text    NOT NULL,
    slug          text    NOT NULL UNIQUE,
    razon_social  text,
    cuit          text,
    url           text,
    logo_url      text,
    UNIQUE (id_comercio, id_bandera)
);

CREATE TABLE sucursales (
    id             serial PRIMARY KEY,
    cadena_id      integer NOT NULL REFERENCES cadenas (id),
    id_sucursal    text    NOT NULL,          -- código propio del comercio
    nombre         text    NOT NULL,
    tipo           text,
    direccion      text,
    barrio         text,
    localidad      text,
    provincia      text,                      -- ISO 3166-2 (AR-B, AR-C, ...)
    codigo_postal  text,
    lat            double precision,
    lng            double precision,
    geom           geography (Point, 4326) GENERATED ALWAYS AS (
                       CASE WHEN lat IS NOT NULL AND lng IS NOT NULL
                            THEN ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
                       END
                   ) STORED,
    ultima_fecha   date,                      -- último día con datos cargados
    UNIQUE (cadena_id, id_sucursal)
);
CREATE INDEX sucursales_geom_idx ON sucursales USING gist (geom);

CREATE TABLE productos (
    id          serial PRIMARY KEY,
    ean         text    NOT NULL UNIQUE,
    nombre      text    NOT NULL,
    marca       text,
    cantidad    numeric(12, 3),               -- en la unidad base
    unidad      text,                         -- g | ml | un | m | m2
    categoria   text,
    imagen_url  text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE precios (
    producto_id    integer       NOT NULL,
    sucursal_id    integer       NOT NULL,
    fecha          date          NOT NULL,
    precio_lista   numeric(12, 2),            -- NULL = el producto dejó de informarse
    precio_promo1  numeric(12, 2),            -- promo de alcance general
    promo1_desc    text,
    precio_promo2  numeric(12, 2),            -- promo con condiciones (tarjeta, medio de pago)
    promo2_desc    text,
    PRIMARY KEY (producto_id, sucursal_id, fecha)
) PARTITION BY RANGE (fecha);
-- Las particiones mensuales (precios_YYYY_MM) las crea la ingesta antes de cargar cada día.

CREATE TABLE precio_actual (
    producto_id    integer       NOT NULL REFERENCES productos (id),
    sucursal_id    integer       NOT NULL REFERENCES sucursales (id),
    desde          date          NOT NULL,
    precio_lista   numeric(12, 2) NOT NULL,
    precio_promo1  numeric(12, 2),
    promo1_desc    text,
    precio_promo2  numeric(12, 2),
    promo2_desc    text,
    PRIMARY KEY (producto_id, sucursal_id)
);
CREATE INDEX precio_actual_sucursal_idx ON precio_actual (sucursal_id);

CREATE TABLE ingest_runs (
    id             bigserial PRIMARY KEY,
    fuente         text        NOT NULL,      -- 'sepa'
    fecha          date,                      -- fecha de vigencia de los datos
    zona           text,
    estado         text        NOT NULL CHECK (estado IN ('corriendo', 'ok', 'error')),
    iniciado_at    timestamptz NOT NULL DEFAULT now(),
    terminado_at   timestamptz,
    duracion_ms    integer,
    filas          integer,                   -- filas de precios leídas en zona
    filas_cambios  integer,                   -- filas escritas en `precios`
    detalle        jsonb,                     -- contadores por comercio, archivos omitidos
    error          text
);
CREATE INDEX ingest_runs_fuente_fecha_idx ON ingest_runs (fuente, fecha DESC);
