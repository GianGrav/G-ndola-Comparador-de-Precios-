import cors from '@fastify/cors'
import Fastify, { type FastifyServerOptions } from 'fastify'
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'

import type { Db } from './db/client.js'
import { compararRoutes } from './routes/comparar.js'
import { healthRoutes } from './routes/health.js'
import { canastasRoutes } from './routes/canastas.js'
import { categoriasRoutes } from './routes/categorias.js'
import { ipcRoutes } from './routes/ipc.js'
import { mercadoRoutes } from './routes/mercado.js'
import { productosRoutes } from './routes/productos.js'
import { sucursalesRoutes } from './routes/sucursales.js'

export interface AppOptions {
  db: Db
  corsOrigin?: string
  logger?: FastifyServerOptions['logger']
}

export async function buildApp({ db, corsOrigin = '', logger = false }: AppOptions) {
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>()
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)

  const origins = corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  await app.register(cors, {
    origin: origins.length ? origins : false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  })

  app.setErrorHandler((err, req, reply) => {
    if (hasZodFastifySchemaValidationErrors(err)) {
      return reply.code(400).send({
        error: 'parametros_invalidos',
        detalles: err.validation.map((v) => ({
          campo: v.instancePath || v.params,
          mensaje: v.message,
        })),
      })
    }
    req.log.error(err)
    return reply.code(500).send({ error: 'error_interno' })
  })

  app.decorate('db', db)
  await app.register(healthRoutes)
  await app.register(mercadoRoutes)
  await app.register(canastasRoutes)
  await app.register(categoriasRoutes)
  await app.register(ipcRoutes)
  await app.register(productosRoutes)
  await app.register(sucursalesRoutes)
  await app.register(compararRoutes)
  return app
}

declare module 'fastify' {
  interface FastifyInstance {
    db: Db
  }
}

export type App = Awaited<ReturnType<typeof buildApp>>
