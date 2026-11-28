import { sql } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

const Categoria = z.object({
  slug: z.string(),
  nombre: z.string(),
  super: z.boolean(),
  productos: z.number(),
})

/** Rubros (derivados del nombre en la migración 0005) con cuántos productos tienen precio hoy. */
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
}
