import { desc, eq, sql } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { ingestRuns } from '../db/schema.js'

const Respuesta = z.object({
  status: z.enum(['ok', 'degradado']),
  db: z.enum(['ok', 'error']),
  ultimaIngesta: z
    .object({
      fecha: z.string().nullable(),
      estado: z.string(),
      zona: z.string().nullable(),
      terminadoAt: z.string().nullable(),
      duracionMs: z.number().nullable(),
      filas: z.number().nullable(),
      filasCambios: z.number().nullable(),
    })
    .nullable(),
  ultimaIngestaOk: z.string().nullable(),
})

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/health',
    { schema: { response: { 200: Respuesta, 503: Respuesta } } },
    async (_req, reply) => {
      try {
        const [ultima] = await app.db
          .select()
          .from(ingestRuns)
          .where(eq(ingestRuns.fuente, 'sepa'))
          .orderBy(desc(ingestRuns.id))
          .limit(1)
        const [ok] = await app.db
          .select({ fecha: sql<string | null>`max(${ingestRuns.fecha})` })
          .from(ingestRuns)
          .where(sql`${ingestRuns.fuente} = 'sepa' AND ${ingestRuns.estado} = 'ok'`)
        return {
          status: 'ok' as const,
          db: 'ok' as const,
          ultimaIngesta: ultima
            ? {
                fecha: ultima.fecha,
                estado: ultima.estado,
                zona: ultima.zona,
                terminadoAt: ultima.terminadoAt?.toISOString() ?? null,
                duracionMs: ultima.duracionMs,
                filas: ultima.filas,
                filasCambios: ultima.filasCambios,
              }
            : null,
          ultimaIngestaOk: ok?.fecha ?? null,
        }
      } catch (err) {
        app.log.error(err, 'health: la base no responde')
        return reply
          .code(503)
          .send({ status: 'degradado', db: 'error', ultimaIngesta: null, ultimaIngestaOk: null })
      }
    },
  )
}
