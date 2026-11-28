import { sql } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { RespuestaError } from '../schemas.js'

const Categoria = z.object({
  slug: z.string(),
  nombre: z.string(),
  super: z.boolean(),
  productos: z.number(),
})

const Subcategoria = z.object({ slug: z.string(), nombre: z.string(), productos: z.number() })
const Marca = z.object({ marca: z.string(), productos: z.number() })

/**
 * Rubros y subrubros (derivados del nombre, migraciones 0005 y 0006) con cuántos productos
 * tienen precio hoy. El detalle de un rubro trae también las marcas más presentes, para
 * filtrar adentro sin escribir.
 */
export const categoriasRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/categorias',
    { schema: { response: { 200: z.object({ items: z.array(Categoria) }) } } },
    async () => {
      const rows = await app.db.execute<z.infer<typeof Categoria>>(sql`
        SELECT c.slug, c.nombre, c.super, count(DISTINCT pc.producto_id)::int AS productos
        FROM categorias c
        LEFT JOIN productos p ON p.categoria = c.slug
        LEFT JOIN precio_cadena_actual pc ON pc.producto_id = p.id
        GROUP BY c.slug
        ORDER BY c.orden`)
      return { items: [...rows] }
    },
  )

  app.get(
    '/categorias/:slug',
    {
      schema: {
        params: z.object({ slug: z.string().regex(/^[a-z-]{2,30}$/) }),
        querystring: z.object({
          subcategoria: z
            .string()
            .regex(/^[a-z-]{2,60}$/)
            .optional(),
        }),
        response: {
          200: Categoria.extend({
            subcategorias: z.array(Subcategoria),
            marcas: z.array(Marca),
          }),
          404: RespuestaError,
        },
      },
    },
    async (req, reply) => {
      const { slug } = req.params
      const { subcategoria } = req.query
      const [c] = await app.db.execute<z.infer<typeof Categoria>>(sql`
        SELECT c.slug, c.nombre, c.super, count(DISTINCT pc.producto_id)::int AS productos
        FROM categorias c
        LEFT JOIN productos p ON p.categoria = c.slug
        LEFT JOIN precio_cadena_actual pc ON pc.producto_id = p.id
        WHERE c.slug = ${slug}
        GROUP BY c.slug`)
      if (!c) return reply.code(404).send({ error: 'categoria_no_encontrada' })

      // Con precio hoy: un producto cuenta una vez aunque lo vendan varias cadenas.
      const conPrecio = sql`EXISTS (SELECT 1 FROM precio_cadena_actual x WHERE x.producto_id = p.id)`
      const [subs, marcas] = await Promise.all([
        app.db.execute<z.infer<typeof Subcategoria>>(sql`
          SELECT s.slug, s.nombre, count(p.id)::int AS productos
          FROM subcategorias s
          JOIN productos p ON p.subcategoria = s.slug AND ${conPrecio}
          WHERE s.categoria = ${slug}
          GROUP BY s.slug
          ORDER BY s.orden`),
        app.db.execute<z.infer<typeof Marca>>(sql`
          SELECT min(p.marca) AS marca, count(*)::int AS productos
          FROM productos p
          WHERE p.categoria = ${slug} AND p.marca IS NOT NULL AND p.marca <> ''
            -- Sin marca no es un filtro útil.
            AND upper(p.marca) NOT IN ('SIN MARCA', 'GENERICO', 'GENERICA', 'VARIOS', 'S/M', 'S/MARCA')
            AND ${subcategoria ? sql`p.subcategoria = ${subcategoria}` : sql`true`}
            AND ${conPrecio}
          GROUP BY upper(p.marca)
          HAVING count(*) >= 2
          ORDER BY count(*) DESC, 1
          LIMIT 24`),
      ])
      return { ...c, subcategorias: [...subs], marcas: [...marcas] }
    },
  )
}
