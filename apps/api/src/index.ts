import { buildApp } from './app.js'
import { loadConfig } from './config.js'
import { createDb } from './db/client.js'

const config = loadConfig()
const { db, close } = createDb(config.DATABASE_URL)
const app = await buildApp({
  db,
  corsOrigin: config.CORS_ORIGIN,
  logger: { level: config.LOG_LEVEL },
})

app.addHook('onClose', async () => {
  await close()
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => process.exit(0))
  })
}

try {
  // '::' escucha en IPv4 e IPv6 (en Windows `localhost` resuelve a ::1).
  await app.listen({ port: config.API_PORT, host: '::' })
} catch (err) {
  app.log.error(err)
  process.exit(1)
}
