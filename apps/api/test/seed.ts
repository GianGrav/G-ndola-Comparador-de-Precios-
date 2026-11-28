/**
 * Datos mínimos y deterministas para los tests de la API.
 *
 * - Hoy (último día cargado): 2026-11-27.
 * - Dos cadenas (Disco, DIA) y tres sucursales: dos cerca del Obelisco y una en La Plata.
 * - Yerba: sube de 2500 a 2750 en Disco el 2026-11-25 (+10%); en DIA queda en 2400.
 * - Leche: solo en Disco Obelisco. Se usa para probar faltantes en /comparar.
 */
import type postgres from 'postgres'

export const HOY = '2026-11-27'
export const ids = {
  disco: 1,
  dia: 2,
  sucObelisco: 1,
  sucCongreso: 2,
  sucLaPlata: 3,
  yerba: 1,
  leche: 2,
}
export const OBELISCO = { lat: -34.603722, lng: -58.381592 }

export async function sembrar(sql: postgres.Sql) {
  await sql`TRUNCATE canasta_items, canastas, ipc CASCADE`
  await sql`INSERT INTO ipc (serie_id, mes, indice) VALUES
            ('146.3_IALIMENGBA_DICI_M_40', '2026-09-01', 100), ('146.3_IALIMENGBA_DICI_M_40', '2026-10-01', 102),
            ('148.3_INIVELGBA_DICI_M_21', '2026-09-01', 100), ('148.3_INIVELGBA_DICI_M_21', '2026-10-01', 101)`
  await sql`TRUNCATE precio_actual, precios, productos, sucursales, cadenas, ingest_runs
            RESTART IDENTITY CASCADE`
  await sql`CREATE TABLE IF NOT EXISTS precios_2026_11 PARTITION OF precios
            FOR VALUES FROM ('2026-11-01') TO ('2026-12-01')`
  await sql`INSERT INTO cadenas (id_comercio, id_bandera, nombre, slug) VALUES
            (9, 2, 'Disco', 'disco'), (15, 1, 'Supermercados DIA', 'supermercados-dia')`
  await sql`INSERT INTO sucursales (cadena_id, id_sucursal, nombre, direccion, lat, lng, ultima_fecha) VALUES
            (1, '10', 'Disco Obelisco',  'Corrientes 1000', -34.6040, -58.3820, ${HOY}),
            (2, '1',  'DIA Congreso',    'Callao 100',      -34.6090, -58.3920, ${HOY}),
            (1, '20', 'Disco La Plata',  'Calle 7 1000',    -34.9214, -57.9544, ${HOY})`
  await sql`INSERT INTO productos (ean, nombre, marca, cantidad, unidad) VALUES
            ('7790000000028', 'YERBA MATE PLAYADITO PAQ 500 GRM', 'PLAYADITO', 500, 'g'),
            ('7790000000035', 'Leche Entera Sachet 1 L', 'La Serenísima', 1000, 'ml')`
  await sql`UPDATE productos SET categoria = categorizar(nombre, unidad)`
  // precios: solo cambios
  await sql`INSERT INTO precios (producto_id, sucursal_id, fecha, precio_lista, precio_promo1, promo1_desc) VALUES
            (1, 1, '2026-11-15', 2500, NULL, NULL),
            (1, 1, '2026-11-25', 2750, 2600, 'Promo 2x1'),
            (1, 2, '2026-11-15', 2400, NULL, NULL),
            (1, 3, '2026-11-15', 2600, NULL, NULL),
            (2, 1, '2026-11-15', 1200, NULL, NULL)`
  await sql`INSERT INTO precio_actual (producto_id, sucursal_id, desde, precio_lista, precio_promo1, promo1_desc) VALUES
            (1, 1, '2026-11-25', 2750, 2600, 'Promo 2x1'),
            (1, 2, '2026-11-15', 2400, NULL, NULL),
            (1, 3, '2026-11-15', 2600, NULL, NULL),
            (2, 1, '2026-11-15', 1200, NULL, NULL)`
  await sql`INSERT INTO ingest_runs (fuente, fecha, zona, estado, terminado_at, duracion_ms, filas, filas_cambios)
            VALUES ('sepa', '2026-11-26', 'amba', 'ok', now(), 1000, 4, 4),
                   ('sepa', ${HOY}, 'amba', 'ok', now(), 1200, 4, 1)`
  for (const vista of [
    'precio_cadena_actual',
    'precio_dudoso',
    'fechas_mercado',
    'variacion_producto_cadena',
    'variacion_producto',
    'variacion_cadena',
    'resumen_mercado',
  ]) {
    await sql.unsafe(`REFRESH MATERIALIZED VIEW ${vista}`)
  }
}
