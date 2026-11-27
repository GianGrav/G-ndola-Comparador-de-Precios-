import Fastify from 'fastify'

const app = Fastify({ logger: true })

// Placeholder de la etapa 0. En la etapa 2 suma la última corrida de ingesta.
app.get('/health', async () => ({ status: 'ok' }))

const port = Number(process.env.API_PORT ?? 3001)

app.listen({ port, host: '::' }).catch((err) => {
  app.log.error(err)
  process.exit(1)
})
