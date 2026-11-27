import { sql } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { Cadena } from '../schemas.js'

const Sucursal = z.object({
  id: z.number(),
  nombre: z.string(),
  tipo: z.string().nullable(),
  direccion: z.string().nullable(),
  localidad: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  distanciaM: z.number(),
  cadena: Cadena,
})

export const sucursalesRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/sucursales/cercanas',
    {
      schema: {
        querystring: z.object({
          lat: z.coerce.number().min(-90).max(90),
          lng: z.coerce.number().min(-180).max(180),
          radio: z.coerce.number().int().min(100).max(20_000).default(2_000), // metros
          limite: z.coerce.number().int().min(1).max(100).default(50),
        }),
        response: { 200: z.object({ items: z.array(Sucursal) }) },
      },
    },
    async (req) => {
      const { lat, lng, radio, limite } = req.query
      // geography: ST_DWithin usa metros y el índice GiST de sucursales.geom.
      const punto = sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`
      const rows = await app.db.execute<
        Omit<z.infer<typeof Sucursal>, 'cadena'> & {
          cadenaId: number
          cadenaNombre: string
          cadenaSlug: string
          cadenaLogo: string | null
        }
      >(sql`
        SELECT s.id, s.nombre, s.tipo, s.direccion, s.localidad, s.lat, s.lng,
               round(ST_Distance(s.geom, ${punto}))::int AS "distanciaM",
               c.id AS "cadenaId", c.nombre AS "cadenaNombre", c.slug AS "cadenaSlug",
               c.logo_url AS "cadenaLogo"
        FROM sucursales s
        JOIN cadenas c ON c.id = s.cadena_id
        WHERE ST_DWithin(s.geom, ${punto}, ${radio})
        ORDER BY s.geom <-> ${punto}
        LIMIT ${limite}`)
      return {
        items: rows.map(({ cadenaId, cadenaNombre, cadenaSlug, cadenaLogo, ...s }) => ({
          ...s,
          cadena: { id: cadenaId, nombre: cadenaNombre, slug: cadenaSlug, logoUrl: cadenaLogo },
        })),
      }
    },
  )
}
