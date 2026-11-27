-- Se ejecuta solo la primera vez que se crea el volumen.
-- El esquema de tablas va en migraciones (etapa 1), no acá.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS postgis;
