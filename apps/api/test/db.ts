/**
 * Base de test: usa API_TEST_DATABASE_URL o `<DATABASE_URL>_test_api`, la crea si no existe y aplica
 * db/migrations con el mismo criterio que `gondola-ingest migrar` (tabla schema_migrations).
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import postgres from 'postgres'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

function cargarEnv() {
  const archivo = join(raiz, '.env')
  if (!existsSync(archivo)) return
  for (const linea of readFileSync(archivo, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
    if (m && process.env[m[1]!] === undefined)
      process.env[m[1]!] = m[2]!.replace(/^['"]|['"]$/g, '')
  }
}

export async function urlTest(): Promise<string> {
  cargarEnv()
  if (process.env.API_TEST_DATABASE_URL) return process.env.API_TEST_DATABASE_URL
  const base = process.env.DATABASE_URL
  if (!base) throw new Error('Falta DATABASE_URL o API_TEST_DATABASE_URL para los tests')
  const url = new URL(base)
  // Base propia (no la `_test` de la ingesta): `pnpm -r test` corre ambos paquetes en paralelo.
  const nombre = `${url.pathname.slice(1) || 'gondola'}_test_api`
  const admin = postgres(base, { max: 1, onnotice: () => {} })
  try {
    const existe = await admin`SELECT 1 FROM pg_database WHERE datname = ${nombre}`
    if (existe.length === 0) await admin.unsafe(`CREATE DATABASE "${nombre}"`)
  } finally {
    await admin.end()
  }
  url.pathname = `/${nombre}`
  return url.toString()
}

export async function migrar(sql: postgres.Sql) {
  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (
              nombre text PRIMARY KEY, aplicada_at timestamptz NOT NULL DEFAULT now())`
  const aplicadas = new Set((await sql`SELECT nombre FROM schema_migrations`).map((r) => r.nombre))
  const dir = join(raiz, 'db', 'migrations')
  for (const archivo of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    if (aplicadas.has(archivo)) continue
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(dir, archivo), 'utf8'))
      await tx`INSERT INTO schema_migrations (nombre) VALUES (${archivo})`
    })
  }
}
