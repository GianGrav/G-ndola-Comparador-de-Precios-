import { sql, type SQL } from 'drizzle-orm'

import type { Db } from '../db/client.js'

/**
 * Días de tolerancia para seguir considerando vigente un precio de una sucursal que no informó.
 * Algunos días SEPA no trae a todos los comercios (el 2026-11-27 faltaron Disco/Jumbo/Vea):
 * no queremos que esas cadenas desaparezcan del gráfico por un día sin datos, pero tampoco
 * mostrar para siempre el precio de una sucursal cerrada.
 */
export const DIAS_TOLERANCIA = 3

export type PuntoCadena = {
  fecha: string
  cadenaId: number
  min: number
  max: number
  mediana: number
  sucursales: number
}

/** Fecha del último día cargado con éxito (la "hoy" de los datos). */
export async function ultimaFecha(db: Db): Promise<string | null> {
  const rows = await db.execute<{ fecha: string | null }>(
    sql`SELECT to_char(max(fecha), 'YYYY-MM-DD') AS fecha
        FROM ingest_runs WHERE fuente = 'sepa' AND estado = 'ok'`,
  )
  return rows[0]?.fecha ?? null
}

/**
 * Reconstruye el precio por cadena y día a partir de `precios`, que solo guarda cambios.
 * Para cada sucursal arma tramos [fecha, siguiente cambio) y los cruza con los días pedidos.
 */
async function preciosPorCadena(
  db: Db,
  productoId: number,
  dias: SQL,
  hasta: string,
  cadenaId?: number,
): Promise<PuntoCadena[]> {
  const filtroCadena = cadenaId === undefined ? sql`` : sql`AND s.cadena_id = ${cadenaId}`
  const rows = await db.execute<PuntoCadena>(sql`
    WITH tramos AS (
      SELECT p.sucursal_id, s.cadena_id, s.ultima_fecha, p.fecha AS desde, p.precio_lista,
             lead(p.fecha) OVER (PARTITION BY p.sucursal_id ORDER BY p.fecha) AS hasta
      FROM precios p
      JOIN sucursales s ON s.id = p.sucursal_id
      WHERE p.producto_id = ${productoId} AND p.fecha <= ${hasta}::date ${filtroCadena}
    ), dias AS (${dias})
    SELECT to_char(d.fecha, 'YYYY-MM-DD')                                     AS fecha,
           t.cadena_id                                                         AS "cadenaId",
           min(t.precio_lista)::float8                                         AS min,
           max(t.precio_lista)::float8                                         AS max,
           round(percentile_cont(0.5) WITHIN GROUP (ORDER BY t.precio_lista)::numeric, 2)::float8
                                                                               AS mediana,
           count(*)::int                                                       AS sucursales
    FROM dias d
    JOIN tramos t ON t.desde <= d.fecha
                 AND (t.hasta IS NULL OR t.hasta > d.fecha)
                 AND d.fecha <= t.ultima_fecha + ${DIAS_TOLERANCIA}::int
    WHERE t.precio_lista IS NOT NULL
    GROUP BY d.fecha, t.cadena_id
    ORDER BY d.fecha, t.cadena_id`)
  return [...rows]
}

export function historialPorCadena(
  db: Db,
  productoId: number,
  desde: string,
  hasta: string,
  cadenaId?: number,
) {
  const dias = sql`SELECT d::date AS fecha
                   FROM generate_series(${desde}::date, ${hasta}::date, interval '1 day') d`
  return preciosPorCadena(db, productoId, dias, hasta, cadenaId)
}

export function preciosEnFechas(db: Db, productoId: number, fechas: string[]) {
  const hasta = fechas.reduce((a, b) => (a > b ? a : b))
  const lista = sql.join(
    fechas.map((f) => sql`${f}::date`),
    sql`, `,
  )
  const dias = sql`SELECT unnest(ARRAY[${lista}]) AS fecha`
  return preciosPorCadena(db, productoId, dias, hasta)
}

/** Resta días a una fecha ISO (YYYY-MM-DD) sin pasar por zonas horarias. */
export function restarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

/**
 * Variación del producto entre `desde` y `hasta`: promedio de la variación de la mediana de cada
 * cadena presente en ambas fechas. Promediar por cadena evita que domine la cadena con más
 * sucursales (DIA tiene 754 en AMBA).
 */
export function variacion(puntos: PuntoCadena[], desde: string, hasta: string): number | null {
  const antes = new Map(puntos.filter((p) => p.fecha === desde).map((p) => [p.cadenaId, p.mediana]))
  const cambios = puntos
    .filter((p) => p.fecha === hasta && antes.has(p.cadenaId))
    .map((p) => p.mediana / antes.get(p.cadenaId)! - 1)
  if (cambios.length === 0) return null
  const promedio = cambios.reduce((a, b) => a + b, 0) / cambios.length
  return Math.round(promedio * 10000) / 10000
}
