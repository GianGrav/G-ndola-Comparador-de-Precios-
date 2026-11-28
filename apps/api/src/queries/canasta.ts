import { sql } from 'drizzle-orm'

import type { Db } from '../db/client.js'
import { DIAS_TOLERANCIA } from './precios.js'

export type ItemCanasta = {
  productoId: number
  ean: string
  nombre: string
  marca: string | null
  cantidad: number
  presentacion: number | null
  unidad: string | null
  categoria: string | null
  /** Mediana de las medianas por cadena: el precio "típico" en AMBA. */
  precioTipico: number | null
  precioMin: number | null
  cadenas: number
  /** Precio de hoy en cada cadena que lo tiene (mediana de sus sucursales). */
  precios: { cadenaId: number; precio: number }[]
}

export type TotalCadena = {
  cadenaId: number
  nombre: string
  slug: string
  logoUrl: string | null
  total: number
  items: number
}

export async function itemsDeCanasta(db: Db, canastaId: string): Promise<ItemCanasta[]> {
  const rows = await db.execute<ItemCanasta>(sql`
    SELECT p.id AS "productoId", p.ean, p.nombre, p.marca, ci.cantidad::float8 AS cantidad,
           p.cantidad::float8 AS presentacion, p.unidad, p.categoria,
           round(percentile_cont(0.5) WITHIN GROUP (ORDER BY pc.precio_mediana)::numeric, 2)::float8
             AS "precioTipico",
           min(pc.precio_min)::float8 AS "precioMin",
           count(pc.cadena_id)::int AS cadenas,
           coalesce(
             json_agg(json_build_object('cadenaId', pc.cadena_id, 'precio', pc.precio_mediana::float8)
                      ORDER BY pc.precio_mediana)
               FILTER (WHERE pc.cadena_id IS NOT NULL),
             '[]') AS precios
    FROM canasta_items ci
    JOIN productos p ON p.id = ci.producto_id
    -- Sin precios dudosos (migración 0007): un error de carga no puede ser "lo más barato".
    LEFT JOIN precio_cadena_confiable pc ON pc.producto_id = p.id AND NOT pc.dudoso
    WHERE ci.canasta_id = ${canastaId}
    GROUP BY p.id, ci.cantidad, ci.agregado_at
    ORDER BY ci.agregado_at, p.id`)
  return [...rows]
}

/** Cuánto sale la canasta en cada cadena (mediana de sus sucursales por producto). */
export async function totalesPorCadena(db: Db, canastaId: string): Promise<TotalCadena[]> {
  const rows = await db.execute<TotalCadena>(sql`
    SELECT c.id AS "cadenaId", c.nombre, c.slug, c.logo_url AS "logoUrl",
           round(sum(ci.cantidad * pc.precio_mediana), 2)::float8 AS total,
           count(*)::int AS items
    FROM canasta_items ci
    JOIN precio_cadena_confiable pc ON pc.producto_id = ci.producto_id AND NOT pc.dudoso
    JOIN cadenas c ON c.id = pc.cadena_id
    WHERE ci.canasta_id = ${canastaId}
    GROUP BY c.id`)
  return [...rows]
}

export type PrecioTipicoDia = {
  fecha: string
  productoId: number
  precio: number
}

/**
 * Precio típico (mediana entre cadenas de la mediana de cada cadena) por producto y día,
 * reconstruido desde la tabla de cambios. Misma lógica de tramos que el historial de un
 * producto, para varios productos a la vez.
 */
export async function preciosTipicosPorDia(
  db: Db,
  productoIds: number[],
  desde: string,
  hasta: string,
): Promise<PrecioTipicoDia[]> {
  if (productoIds.length === 0) return []
  const ids = sql.join(
    productoIds.map((id) => sql`${id}`),
    sql`, `,
  )
  const rows = await db.execute<PrecioTipicoDia>(sql`
    WITH tramos AS (
      SELECT p.producto_id, p.sucursal_id, s.cadena_id, s.ultima_fecha, p.fecha AS desde,
             p.precio_lista,
             lead(p.fecha) OVER (PARTITION BY p.producto_id, p.sucursal_id ORDER BY p.fecha) AS hasta
      FROM precios p
      JOIN sucursales s ON s.id = p.sucursal_id
      WHERE p.producto_id IN (${ids}) AND p.fecha <= ${hasta}::date
    ),
    dias AS (
      SELECT d::date AS fecha
      FROM generate_series(${desde}::date, ${hasta}::date, interval '1 day') d
    ),
    por_cadena AS (
      SELECT d.fecha, t.producto_id, t.cadena_id,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY t.precio_lista) AS mediana
      FROM dias d
      JOIN tramos t ON t.desde <= d.fecha
                   AND (t.hasta IS NULL OR t.hasta > d.fecha)
                   AND d.fecha <= t.ultima_fecha + ${DIAS_TOLERANCIA}::int
      WHERE t.precio_lista IS NOT NULL
      GROUP BY d.fecha, t.producto_id, t.cadena_id
    )
    SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, producto_id AS "productoId",
           round(percentile_cont(0.5) WITHIN GROUP (ORDER BY mediana)::numeric, 2)::float8 AS precio
    FROM por_cadena
    GROUP BY fecha, producto_id
    ORDER BY fecha, producto_id`)
  return [...rows]
}

export type PuntoCanasta = {
  fecha: string
  total: number
}

/**
 * Serie del total de la canasta. Para que la serie mida precios y no altas o bajas de
 * productos, usa solo los productos con precio el primer y el último día (`incluidos`); si a
 * un producto le falta un día intermedio, arrastra el último precio conocido.
 */
export function serieCanasta(
  precios: PrecioTipicoDia[],
  cantidades: Map<number, number>,
): { puntos: PuntoCanasta[]; incluidos: number[] } {
  const fechas = [...new Set(precios.map((p) => p.fecha))].sort()
  if (fechas.length === 0) return { puntos: [], incluidos: [] }
  const primera = fechas[0]!
  const ultima = fechas.at(-1)!
  const porDia = new Map<string, Map<number, number>>()
  for (const p of precios) {
    if (!porDia.has(p.fecha)) porDia.set(p.fecha, new Map())
    porDia.get(p.fecha)!.set(p.productoId, p.precio)
  }
  const incluidos = [...cantidades.keys()].filter(
    (id) => porDia.get(primera)?.has(id) && porDia.get(ultima)?.has(id),
  )
  const ultimoConocido = new Map<number, number>()
  const puntos = fechas.map((fecha) => {
    const dia = porDia.get(fecha)!
    let total = 0
    for (const id of incluidos) {
      const precio = dia.get(id) ?? ultimoConocido.get(id)!
      ultimoConocido.set(id, precio)
      total += precio * (cantidades.get(id) ?? 0)
    }
    return { fecha, total: Math.round(total * 100) / 100 }
  })
  return { puntos, incluidos }
}
