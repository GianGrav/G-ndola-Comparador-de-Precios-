-- Precios dudosos: probables errores de carga en SEPA.
--
-- Un precio de cadena es dudoso si el producto lo venden 3+ cadenas y esa cadena cobra menos de
-- la mitad o más del doble de la mediana de las demás (p. ej. un "1 kg" informado con el precio
-- de 100 g). Con datos reales de AMBA son ~160 de 177.000 precios por cadena: alcanza para que
-- no aparezcan como "lo más barato" ni distorsionen la canasta, sin esconder ofertas reales
-- (una leche 35 % más barata en una cadena sigue contando).
--
-- No se borran: la ficha los muestra marcados y fuera de los cálculos.

CREATE MATERIALIZED VIEW precio_dudoso AS
WITH otras AS (
    SELECT a.producto_id, a.cadena_id, a.precio_mediana,
           (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY b.precio_mediana)
            FROM precio_cadena_actual b
            WHERE b.producto_id = a.producto_id AND b.cadena_id <> a.cadena_id) AS referencia,
           (SELECT count(*) FROM precio_cadena_actual b
            WHERE b.producto_id = a.producto_id AND b.cadena_id <> a.cadena_id) AS n
    FROM precio_cadena_actual a
    WHERE a.producto_id IN (
        SELECT producto_id FROM precio_cadena_actual GROUP BY producto_id HAVING count(*) >= 3)
)
SELECT producto_id, cadena_id, precio_mediana, round(referencia::numeric, 2) AS referencia
FROM otras
WHERE n >= 2 AND (precio_mediana < referencia * 0.5 OR precio_mediana > referencia * 2);

CREATE UNIQUE INDEX precio_dudoso_pk ON precio_dudoso (producto_id, cadena_id);

-- Precio por cadena con la marca de dudoso. Lo usan la búsqueda, la canasta y la ficha.
CREATE VIEW precio_cadena_confiable AS
SELECT pc.*, (d.producto_id IS NOT NULL) AS dudoso, d.referencia
FROM precio_cadena_actual pc
LEFT JOIN precio_dudoso d USING (producto_id, cadena_id);
