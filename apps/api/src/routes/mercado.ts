import { sql } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { Cadena, Fecha, RespuestaError } from '../schemas.js'

/**
 * Panorama del mercado para el inicio: resumen del día, índice general, productos que más
 * subieron y bajaron, y variación por cadena. Todo sale de vistas materializadas que la
 * ingesta refresca (migración 0003), así que la consulta es barata.
 *
 * Reglas de los rankings (ver la migración para el porqué):
 * - el producto tiene que estar en 3+ comercios con precio en la fecha base;
 * - se descartan variaciones fuera de [-60 %, +150 %] como probables errores de carga;
 * - `categoria=super` (por defecto) deja solo rubros de supermercado (migración 0005): sin
 *   filtro dominan celulares y heladeras. También acepta un rubro puntual o `todos`.
 */
const MIN_COMERCIOS = 3
const VAR_MIN = -0.6
const VAR_MAX = 1.5
const MIN_PRODUCTOS_CADENA = 100

const Movimiento = z.object({
  id: z.number(),
  ean: z.string(),
  nombre: z.string(),
  marca: z.string().nullable(),
  cantidad: z.number().nullable(),
  unidad: z.string().nullable(),
  precioDesde: z.number(),
  variacion: z.number(),
  comercios: z.number(),
})

const Respuesta = z.object({
  periodo: z.enum(['7', '30']),
  hoy: Fecha,
  base: Fecha,
  resumen: z.object({
    precios: z.number(),
    productos: z.number(),
    sucursales: z.number(),
    cadenas: z.number(),
    subasHoy: z.number(),
    bajasHoy: z.number(),
    indice: z.number().nullable(),
    productosIndice: z.number(),
    pctSubieron: z.number().nullable(),
    pctBajaron: z.number().nullable(),
  }),
  subieron: z.array(Movimiento),
  bajaron: z.array(Movimiento),
  cadenas: z.array(
    z.object({
      cadena: Cadena,
      variacion: z.number(),
      pctSubieron: z.number().nullable(),
      productos: z.number(),
    }),
  ),
})

type Fila = z.infer<typeof Movimiento>

export const mercadoRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/mercado',
    {
      schema: {
        querystring: z.object({
          periodo: z.enum(['7', '30']).default('7'),
          categoria: z
            .string()
            .regex(/^[a-z-]{2,30}$/)
            .default('super'),
          limite: z.coerce.number().int().min(1).max(20).default(8),
        }),
        response: { 200: Respuesta, 404: RespuestaError },
      },
    },
    async (req, reply) => {
      const { periodo, categoria, limite } = req.query
      // Nombres de columna fijos según el período (no vienen del usuario sin validar).
      const v = sql.raw(periodo === '7' ? 'var_7d' : 'var_30d')
      const n = sql.raw(periodo === '7' ? 'comercios_7d' : 'comercios_30d')
      const base = sql.raw(periodo === '7' ? 'base7' : 'base30')
      const filtroTipo =
        categoria === 'todos'
          ? sql``
          : categoria === 'super'
            ? sql`AND p.categoria IN (SELECT slug FROM categorias WHERE super)`
            : sql`AND p.categoria = ${categoria}`

      const [resumen] = await app.db.execute<{
        hoy: string
        base: string
        precios: number
        productos: number
        sucursales: number
        cadenas: number
        subasHoy: number
        bajasHoy: number
        indice: number | null
        productosIndice: number
        pctSubieron: number | null
        pctBajaron: number | null
      }>(sql`
        SELECT to_char(r.hoy, 'YYYY-MM-DD') AS hoy, to_char(r.${base}, 'YYYY-MM-DD') AS base,
               r.precios, r.productos, r.sucursales, r.cadenas,
               r.subas_hoy AS "subasHoy", r.bajas_hoy AS "bajasHoy",
               (CASE WHEN ${periodo} = '7' THEN r.indice_7d ELSE r.indice_30d END)::float8 AS indice,
               (SELECT count(*) FROM variacion_producto WHERE ${n} >= ${MIN_COMERCIOS})::int
                 AS "productosIndice",
               (SELECT avg((${v} > 0)::int) FROM variacion_producto WHERE ${n} >= ${MIN_COMERCIOS})::float8
                 AS "pctSubieron",
               (SELECT avg((${v} < 0)::int) FROM variacion_producto WHERE ${n} >= ${MIN_COMERCIOS})::float8
                 AS "pctBajaron"
        FROM resumen_mercado r`)
      if (!resumen) return reply.code(404).send({ error: 'sin_datos' })

      const ranking = (orden: 'ASC' | 'DESC', signo: 'subas' | 'bajas') =>
        app.db.execute<Fila>(sql`
          SELECT p.id, p.ean, p.nombre, p.marca, p.cantidad::float8 AS cantidad, p.unidad,
                 v.precio_desde::float8 AS "precioDesde", v.${v}::float8 AS variacion,
                 v.${n} AS comercios
          FROM variacion_producto v
          JOIN productos p ON p.id = v.producto_id
          WHERE v.${n} >= ${MIN_COMERCIOS}
            AND v.${v} BETWEEN ${VAR_MIN} AND ${VAR_MAX}
            AND ${signo === 'subas' ? sql`v.${v} > 0` : sql`v.${v} < 0`}
            ${filtroTipo}
          ORDER BY v.${v} ${sql.raw(orden)}, v.${n} DESC, p.id
          LIMIT ${limite}`)

      const [subieron, bajaron, cadenas] = await Promise.all([
        ranking('DESC', 'subas'),
        ranking('ASC', 'bajas'),
        app.db.execute<{
          id: number
          nombre: string
          slug: string
          logoUrl: string | null
          variacion: number
          pctSubieron: number | null
          productos: number
        }>(sql`
          SELECT c.id, c.nombre, c.slug, c.logo_url AS "logoUrl",
                 vc.${v}::float8 AS variacion,
                 ${periodo === '7' ? sql`vc.pct_subieron_7d::float8` : sql`NULL::float8`} AS "pctSubieron",
                 vc.${sql.raw(periodo === '7' ? 'productos_7d' : 'productos_30d')} AS productos
          FROM variacion_cadena vc
          JOIN cadenas c ON c.id = vc.cadena_id
          WHERE vc.${sql.raw(periodo === '7' ? 'productos_7d' : 'productos_30d')} >= ${MIN_PRODUCTOS_CADENA}
          ORDER BY vc.${v} DESC`),
      ])

      const { hoy, base: fechaBase, ...resto } = resumen
      return {
        periodo,
        hoy,
        base: fechaBase,
        resumen: resto,
        subieron: [...subieron],
        bajaron: [...bajaron],
        cadenas: cadenas.map(({ id, nombre, slug, logoUrl, ...c }) => ({
          cadena: { id, nombre, slug, logoUrl },
          ...c,
        })),
      }
    },
  )

  // Índice por rubro (y del súper en conjunto): promedio geométrico recortado de la variación
  // de cada producto, la misma cuenta que el índice general. Para la pestaña Datos y el inicio.
  app.get(
    '/mercado/categorias',
    {
      schema: {
        querystring: z.object({ periodo: z.enum(['7', '30']).default('7') }),
        response: {
          200: z.object({
            periodo: z.enum(['7', '30']),
            super: z.object({ variacion: z.number().nullable(), productos: z.number() }),
            rubros: z.array(
              z.object({
                slug: z.string(),
                nombre: z.string(),
                super: z.boolean(),
                variacion: z.number().nullable(),
                pctSubieron: z.number().nullable(),
                pctBajaron: z.number().nullable(),
                productos: z.number(),
              }),
            ),
          }),
        },
      },
    },
    async (req) => {
      const { periodo } = req.query
      const v = sql.raw(periodo === '7' ? 'var_7d' : 'var_30d')
      const n = sql.raw(periodo === '7' ? 'comercios_7d' : 'comercios_30d')
      const base = sql`
        SELECT p.categoria, v.${v} AS var
        FROM variacion_producto v
        JOIN productos p ON p.id = v.producto_id
        WHERE v.${n} >= ${MIN_COMERCIOS} AND v.${v} BETWEEN ${VAR_MIN} AND ${VAR_MAX}`
      const [rubros, [total]] = await Promise.all([
        app.db.execute<{
          slug: string
          nombre: string
          super: boolean
          variacion: number | null
          pctSubieron: number | null
          pctBajaron: number | null
          productos: number
        }>(sql`
          WITH b AS (${base})
          SELECT c.slug, c.nombre, c.super,
                 (exp(avg(ln(greatest(least(1 + b.var, 2.0), 0.5)))) - 1)::float8 AS variacion,
                 avg((b.var > 0)::int)::float8 AS "pctSubieron",
                 avg((b.var < 0)::int)::float8 AS "pctBajaron",
                 count(b.var)::int AS productos
          FROM categorias c
          LEFT JOIN b ON b.categoria = c.slug
          WHERE c.slug <> 'otros'
          GROUP BY c.slug
          HAVING count(b.var) >= 20
          ORDER BY c.orden`),
        app.db.execute<{ variacion: number | null; productos: number }>(sql`
          WITH b AS (${base})
          SELECT (exp(avg(ln(greatest(least(1 + b.var, 2.0), 0.5)))) - 1)::float8 AS variacion,
                 count(*)::int AS productos
          FROM b
          WHERE b.categoria IN (SELECT slug FROM categorias WHERE super)`),
      ])
      return {
        periodo,
        super: { variacion: total?.variacion ?? null, productos: total?.productos ?? 0 },
        rubros: [...rubros],
      }
    },
  )
}
