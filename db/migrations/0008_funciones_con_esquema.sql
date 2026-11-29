-- Funciones que se pueden usar con el search_path vacío.
--
-- pg_restore (y pg_dump) corren con search_path vacío: el índice de búsqueda llamaba a
-- producto_texto_busqueda(), que llamaba a f_unaccent() sin esquema, y al restaurar un dump el
-- índice no se podía crear. Se califica el esquema en el cuerpo (así sigue siendo "inlineable"
-- y el índice se usa igual) y las funciones de categorías fijan su search_path.

CREATE OR REPLACE FUNCTION producto_texto_busqueda(nombre text, marca text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$ SELECT public.f_unaccent(pg_catalog.lower(nombre || ' ' || coalesce(marca, ''))) $$;

ALTER FUNCTION categorizar(text, text) SET search_path = public, pg_catalog;
ALTER FUNCTION subcategorizar(text, text) SET search_path = public, pg_catalog;
ALTER FUNCTION productos_clasificar() SET search_path = public, pg_catalog;
