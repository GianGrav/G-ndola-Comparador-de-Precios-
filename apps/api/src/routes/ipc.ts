import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { seriesIpc } from '../queries/ipc.js'
import { Fecha } from '../schemas.js'

const CLAVES = ['general', 'alimentos', 'nacional'] as const

/** IPC del INDEC (base dic 2016 = 100) con variación mensual e interanual. */
export const ipcRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/ipc',
    {
      schema: {
        querystring: z.object({
          desde: Fecha.default('2024-01-01'),
          hasta: Fecha.default('2100-01-01'),
          series: z
            .string()
            .default('general,alimentos')
            .transform((s) => s.split(',').map((x) => x.trim()))
            .pipe(z.array(z.enum(CLAVES)).min(1)),
        }),
        response: {
          200: z.object({
            series: z.array(
              z.object({
                clave: z.string(),
                nombre: z.string(),
                meses: z.array(
                  z.object({
                    mes: Fecha,
                    indice: z.number(),
                    variacionMensual: z.number().nullable(),
                    variacionInteranual: z.number().nullable(),
                  }),
                ),
              }),
            ),
          }),
        },
      },
    },
    async (req) => {
      const { desde, hasta, series } = req.query
      return { series: await seriesIpc(app.db, series, desde, hasta) }
    },
  )
}
