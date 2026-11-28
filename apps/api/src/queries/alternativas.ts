import { sql } from 'drizzle-orm'

import type { Db } from '../db/client.js'

export type Alternativa = {
  id: number
  ean: string
  nombre: string
  marca: string | null
  cantidad: number
  unidad: string
  precioTipico: number
  /** Precio típico por kilo o litro. */
  porUnidad: number
  cadenas: number
  /** Cuánto más barato por kilo o litro que el original (0,18 = 18 %). */
  ahorro: number
}

/**
 * Productos del mismo subrubro, con presentación parecida (entre la mitad y el doble), que
 * salen más baratos por kilo o litro. Precio típico = mediana entre cadenas de la mediana de
 * cada una, sin precios dudosos. Tienen que ser el mismo tipo de producto (misma primera
 * palabra o nombre parecido). Solo productos que venden 2+ cadenas, para no sugerir algo
 * que no se consigue.
 */
export async function alternativasMasBaratas(
  db: Db,
  productoId: number,
  limite = 3,
): Promise<Alternativa[]> {
  const rows = await db.execute<Alternativa>(sql`
    WITH base AS (
      SELECT p.id, p.subcategoria, p.unidad, p.cantidad, f_unaccent(lower(p.nombre)) AS n,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY pc.precio_mediana) / p.cantidad AS por_unidad
      FROM productos p
      JOIN precio_cadena_confiable pc ON pc.producto_id = p.id AND NOT pc.dudoso
      WHERE p.id = ${productoId} AND p.unidad IN ('g', 'ml') AND p.cantidad > 0
        AND p.subcategoria IS NOT NULL AND p.subcategoria NOT LIKE '%-otros'
      GROUP BY p.id
    ),
    candidatos AS (
      SELECT p.id, p.ean, p.nombre, p.marca, p.cantidad::float8 AS cantidad, p.unidad,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY pc.precio_mediana) AS tipico,
             count(*)::int AS cadenas
      FROM base b
      JOIN productos p ON p.subcategoria = b.subcategoria AND p.unidad = b.unidad
                      AND p.cantidad BETWEEN b.cantidad * 0.5 AND b.cantidad * 2
                      AND p.id <> b.id
                      -- Mismo tipo de producto: misma primera palabra ("yerba", "fideos") o
                      -- nombres parecidos. El subrubro solo junta yerba con café y té.
                      AND (split_part(f_unaccent(lower(p.nombre)), ' ', 1) = split_part(b.n, ' ', 1)
                           OR similarity(f_unaccent(lower(p.nombre)), b.n) > 0.35)
      JOIN precio_cadena_confiable pc ON pc.producto_id = p.id AND NOT pc.dudoso
      GROUP BY p.id
      HAVING count(*) >= 2
    )
    SELECT c.id, c.ean, c.nombre, c.marca, c.cantidad, c.unidad,
           round(c.tipico::numeric, 2)::float8 AS "precioTipico",
           -- por kilo o litro: la cantidad está en g o ml
           round((c.tipico / c.cantidad * 1000)::numeric, 2)::float8 AS "porUnidad",
           c.cadenas,
           round((1 - (c.tipico / c.cantidad) / b.por_unidad)::numeric, 4)::float8 AS ahorro
    FROM candidatos c, base b
    WHERE c.tipico / c.cantidad < b.por_unidad * 0.95
    ORDER BY c.tipico / c.cantidad
    LIMIT ${limite}`)
  return [...rows]
}
