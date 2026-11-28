import { sql } from 'drizzle-orm'

import type { Db } from '../db/client.js'

export type MesIpc = {
  mes: string // YYYY-MM-01
  indice: number
  variacionMensual: number | null
  variacionInteranual: number | null
}

export type SerieIpc = {
  clave: string
  nombre: string
  meses: MesIpc[]
}

export async function seriesIpc(
  db: Db,
  claves: string[],
  desde: string,
  hasta: string,
): Promise<SerieIpc[]> {
  const lista = sql.join(
    claves.map((c) => sql`${c}`),
    sql`, `,
  )
  // Las variaciones se calculan sobre toda la serie y después se recorta el rango, para que el
  // primer mes pedido también tenga su variación mensual e interanual.
  const rows = await db.execute<MesIpc & { clave: string; nombre: string }>(sql`
    WITH v AS (
      SELECT s.clave, s.nombre, i.mes, i.indice::float8 AS indice,
             i.indice / lag(i.indice) OVER w - 1        AS mensual,
             i.indice / lag(i.indice, 12) OVER w - 1    AS interanual
      FROM ipc i JOIN ipc_series s ON s.id = i.serie_id
      WHERE s.clave IN (${lista})
      WINDOW w AS (PARTITION BY s.clave ORDER BY i.mes)
    )
    SELECT clave, nombre, to_char(mes, 'YYYY-MM-DD') AS mes, indice,
           mensual::float8 AS "variacionMensual", interanual::float8 AS "variacionInteranual"
    FROM v
    WHERE mes BETWEEN date_trunc('month', ${desde}::date) AND ${hasta}::date
    ORDER BY clave, mes`)

  const series = new Map<string, SerieIpc>()
  for (const { clave, nombre, ...mes } of rows) {
    if (!series.has(clave)) series.set(clave, { clave, nombre, meses: [] })
    series.get(clave)!.meses.push(mes)
  }
  return [...series.values()]
}

/** Último mes publicado de cada serie, con su variación mensual. */
export async function ultimoIpc(db: Db, claves: string[]): Promise<SerieIpc[]> {
  const series = await seriesIpc(db, claves, '2016-12-01', '2100-01-01')
  return series.map((s) => ({ ...s, meses: s.meses.slice(-1) }))
}

/** Tasa mensual llevada a `dias` días: (1 + m)^(dias / 30.44) - 1. */
export const proporcional = (mensual: number, dias: number) =>
  Math.pow(1 + mensual, dias / 30.44) - 1
