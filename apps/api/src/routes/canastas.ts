import { and, eq, sql } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { canastaItems, canastas, productos } from '../db/schema.js'
import {
  itemsDeCanasta,
  preciosTipicosPorDia,
  serieCanasta,
  totalesPorCadena,
} from '../queries/canasta.js'
import { alternativasMasBaratas } from '../queries/alternativas.js'
import { proporcional, ultimoIpc } from '../queries/ipc.js'
import { restarDias, ultimaFecha } from '../queries/precios.js'
import { Cadena, Fecha, RespuestaError } from '../schemas.js'

/**
 * Canastas sin login: el id (UUID aleatorio) funciona como llave. El navegador lo guarda y con
 * él lee y edita. No se listan canastas ni se puede adivinar un id.
 */
const MAX_ITEMS = 100

const IdCanasta = z.object({ id: z.uuid() })
const Cantidad = z.number().positive().max(999)
const ItemEntrada = z.object({ productoId: z.number().int().positive(), cantidad: Cantidad })

const Item = z.object({
  productoId: z.number(),
  ean: z.string(),
  nombre: z.string(),
  marca: z.string().nullable(),
  cantidad: z.number(),
  presentacion: z.number().nullable(),
  unidad: z.string().nullable(),
  categoria: z.string().nullable(),
  precioTipico: z.number().nullable(),
  precioMin: z.number().nullable(),
  cadenas: z.number(),
  precios: z.array(z.object({ cadenaId: z.number(), precio: z.number() })),
})

const Canasta = z.object({
  id: z.uuid(),
  nombre: z.string(),
  fechaDatos: Fecha.nullable(),
  items: z.array(Item),
  /** Suma de cantidad × precio típico de los items con precio. */
  total: z.number(),
  sinPrecio: z.number(),
  porCadena: z.array(
    z.object({
      cadena: Cadena,
      total: z.number(),
      faltantes: z.number(),
    }),
  ),
})

export const canastasRoutes: FastifyPluginAsyncZod = async (app) => {
  async function armar(id: string) {
    const [c] = await app.db.select().from(canastas).where(eq(canastas.id, id))
    if (!c) return null
    const [items, totales, hoy] = await Promise.all([
      itemsDeCanasta(app.db, id),
      totalesPorCadena(app.db, id),
      ultimaFecha(app.db),
    ])
    const conPrecio = items.filter((i) => i.precioTipico != null)
    const total = conPrecio.reduce((acc, i) => acc + i.cantidad * i.precioTipico!, 0)
    const porCadena = totales
      .map(({ cadenaId, nombre, slug, logoUrl, total, items: n }) => ({
        cadena: { id: cadenaId, nombre, slug, logoUrl },
        total,
        faltantes: items.length - n,
      }))
      // Primero las que tienen todo (un total con faltantes no es comparable), después precio.
      .sort((a, b) => a.faltantes - b.faltantes || a.total - b.total)
    return {
      id: c.id,
      nombre: c.nombre,
      fechaDatos: hoy,
      items,
      total: Math.round(total * 100) / 100,
      sinPrecio: items.length - conPrecio.length,
      porCadena,
    }
  }

  async function productosExisten(ids: number[]) {
    if (ids.length === 0) return true
    const rows = await app.db
      .select({ id: productos.id })
      .from(productos)
      .where(
        sql`${productos.id} IN (${sql.join(
          ids.map((i) => sql`${i}`),
          sql`, `,
        )})`,
      )
    return rows.length === new Set(ids).size
  }

  app.post(
    '/canastas',
    {
      schema: {
        body: z
          .object({
            nombre: z.string().trim().min(1).max(60).optional(),
            items: z.array(ItemEntrada).max(MAX_ITEMS).default([]),
          })
          .default({ items: [] }),
        response: { 201: Canasta, 400: RespuestaError },
      },
    },
    async (req, reply) => {
      const { nombre, items } = req.body
      if (!(await productosExisten(items.map((i) => i.productoId)))) {
        return reply.code(400).send({ error: 'producto_inexistente' })
      }
      const id = await app.db.transaction(async (tx) => {
        const [c] = await tx
          .insert(canastas)
          .values(nombre ? { nombre } : {})
          .returning({ id: canastas.id })
        if (items.length) {
          // Si un producto viene repetido, gana la última cantidad.
          const unicos = new Map(items.map((i) => [i.productoId, i.cantidad]))
          await tx.insert(canastaItems).values(
            [...unicos].map(([productoId, cantidad]) => ({
              canastaId: c!.id,
              productoId,
              cantidad,
            })),
          )
        }
        return c!.id
      })
      return reply.code(201).send((await armar(id))!)
    },
  )

  app.get(
    '/canastas/:id',
    { schema: { params: IdCanasta, response: { 200: Canasta, 404: RespuestaError } } },
    async (req, reply) => {
      const c = await armar(req.params.id)
      return c ?? reply.code(404).send({ error: 'canasta_no_encontrada' })
    },
  )

  app.patch(
    '/canastas/:id',
    {
      schema: {
        params: IdCanasta,
        body: z.object({ nombre: z.string().trim().min(1).max(60) }),
        response: { 200: Canasta, 404: RespuestaError },
      },
    },
    async (req, reply) => {
      const r = await app.db
        .update(canastas)
        .set({ nombre: req.body.nombre, updatedAt: new Date() })
        .where(eq(canastas.id, req.params.id))
        .returning({ id: canastas.id })
      if (!r.length) return reply.code(404).send({ error: 'canasta_no_encontrada' })
      return (await armar(req.params.id))!
    },
  )

  // Agrega un producto o cambia su cantidad (upsert).
  app.post(
    '/canastas/:id/items',
    {
      schema: {
        params: IdCanasta,
        body: ItemEntrada,
        response: { 200: Canasta, 400: RespuestaError, 404: RespuestaError },
      },
    },
    async (req, reply) => {
      const { id } = req.params
      const { productoId, cantidad } = req.body
      const [c] = await app.db.select({ id: canastas.id }).from(canastas).where(eq(canastas.id, id))
      if (!c) return reply.code(404).send({ error: 'canasta_no_encontrada' })
      if (!(await productosExisten([productoId]))) {
        return reply.code(400).send({ error: 'producto_inexistente' })
      }
      const [{ n }] = (await app.db
        .select({ n: sql<number>`count(*)::int` })
        .from(canastaItems)
        .where(eq(canastaItems.canastaId, id))) as [{ n: number }]
      const yaEsta = await app.db
        .select({ p: canastaItems.productoId })
        .from(canastaItems)
        .where(and(eq(canastaItems.canastaId, id), eq(canastaItems.productoId, productoId)))
      if (!yaEsta.length && n >= MAX_ITEMS) {
        return reply.code(400).send({ error: `maximo_${MAX_ITEMS}_productos` })
      }
      await app.db
        .insert(canastaItems)
        .values({ canastaId: id, productoId, cantidad })
        .onConflictDoUpdate({
          target: [canastaItems.canastaId, canastaItems.productoId],
          set: { cantidad },
        })
      await app.db.update(canastas).set({ updatedAt: new Date() }).where(eq(canastas.id, id))
      return (await armar(id))!
    },
  )

  app.delete(
    '/canastas/:id/items/:productoId',
    {
      schema: {
        params: IdCanasta.extend({ productoId: z.coerce.number().int().positive() }),
        response: { 200: Canasta, 404: RespuestaError },
      },
    },
    async (req, reply) => {
      const { id, productoId } = req.params
      const [c] = await app.db.select({ id: canastas.id }).from(canastas).where(eq(canastas.id, id))
      if (!c) return reply.code(404).send({ error: 'canasta_no_encontrada' })
      await app.db
        .delete(canastaItems)
        .where(and(eq(canastaItems.canastaId, id), eq(canastaItems.productoId, productoId)))
      return (await armar(id))!
    },
  )

  // "Cambiá por este y ahorrás": la mejor alternativa por kilo o litro de cada producto.
  app.get(
    '/canastas/:id/alternativas',
    {
      schema: {
        params: IdCanasta,
        response: {
          200: z.object({
            items: z.array(
              z.object({
                productoId: z.number(),
                alternativa: z.object({
                  id: z.number(),
                  nombre: z.string(),
                  marca: z.string().nullable(),
                  cantidad: z.number(),
                  unidad: z.string(),
                  precioTipico: z.number(),
                  porUnidad: z.number(),
                  cadenas: z.number(),
                  ahorro: z.number(),
                }),
              }),
            ),
          }),
          404: RespuestaError,
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params
      const [c] = await app.db.select({ id: canastas.id }).from(canastas).where(eq(canastas.id, id))
      if (!c) return reply.code(404).send({ error: 'canasta_no_encontrada' })
      const items = await app.db
        .select({ productoId: canastaItems.productoId })
        .from(canastaItems)
        .where(eq(canastaItems.canastaId, id))
      const enCanasta = new Set(items.map((i) => i.productoId))
      const resultados = await Promise.all(
        items.map(async ({ productoId }) => {
          // Sin sugerir algo que ya está en la canasta.
          const alt = (await alternativasMasBaratas(app.db, productoId, 4)).find(
            (a) => !enCanasta.has(a.id),
          )
          return alt ? { productoId, alternativa: alt } : null
        }),
      )
      return { items: resultados.filter((r) => r !== null) }
    },
  )

  // Cerca tuyo: cuánto sale la canasta en cada sucursal cercana, con sus precios reales.
  app.get(
    '/canastas/:id/cerca',
    {
      schema: {
        params: IdCanasta,
        querystring: z.object({
          lat: z.coerce.number().min(-90).max(90),
          lng: z.coerce.number().min(-180).max(180),
          radio: z.coerce.number().int().min(300).max(15_000).default(3_000),
          limite: z.coerce.number().int().min(1).max(60).default(30),
        }),
        response: {
          200: z.object({
            items: z.number(),
            sucursales: z.array(
              z.object({
                id: z.number(),
                nombre: z.string(),
                direccion: z.string().nullable(),
                localidad: z.string().nullable(),
                lat: z.number(),
                lng: z.number(),
                distanciaM: z.number(),
                cadena: Cadena,
                total: z.number(),
                totalConPromos: z.number(),
                /** Productos de la canasta que esta sucursal tiene hoy. */
                tiene: z.array(z.number()),
              }),
            ),
          }),
          404: RespuestaError,
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params
      const { lat, lng, radio, limite } = req.query
      const [c] = await app.db.select({ id: canastas.id }).from(canastas).where(eq(canastas.id, id))
      if (!c) return reply.code(404).send({ error: 'canasta_no_encontrada' })
      const punto = sql`ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326)::geography`
      const rows = await app.db.execute<{
        id: number
        nombre: string
        direccion: string | null
        localidad: string | null
        lat: number
        lng: number
        distanciaM: number
        cadenaId: number
        cadenaNombre: string
        cadenaSlug: string
        cadenaLogo: string | null
        total: number
        totalConPromos: number
        tiene: number[]
      }>(sql`
        WITH items AS (
          SELECT producto_id, cantidad FROM canasta_items WHERE canasta_id = ${id}::uuid
        ),
        -- Precio de referencia por producto para descartar errores de carga de una sucursal.
        ref AS (
          SELECT producto_id, percentile_cont(0.5) WITHIN GROUP (ORDER BY precio_mediana) AS ref
          FROM precio_cadena_actual
          WHERE producto_id IN (SELECT producto_id FROM items)
          GROUP BY producto_id
        ),
        suc AS (
          SELECT s.id, s.nombre, s.direccion, s.localidad, s.lat, s.lng, s.cadena_id,
                 round(ST_Distance(s.geom, ${punto}))::int AS dist
          FROM sucursales s
          WHERE ST_DWithin(s.geom, ${punto}, ${radio}::float8)
            -- Solo sucursales que informaron hace poco.
            AND s.ultima_fecha >= (SELECT max(ultima_fecha) FROM sucursales) - 3
          ORDER BY s.geom <-> ${punto}
          LIMIT 80
        ),
        -- MATERIALIZED: si no, Postgres lo recalcula una vez por sucursal (400 ms en vez de 20).
        precios AS MATERIALIZED (
          SELECT a.sucursal_id, a.producto_id, i.cantidad, a.precio_lista,
                 least(a.precio_lista, coalesce(a.precio_promo1, a.precio_lista)) AS con_promo
          -- Producto × sucursal: búsquedas puntuales por la PK de precio_actual.
          FROM items i
          CROSS JOIN suc
          JOIN precio_actual a ON a.producto_id = i.producto_id AND a.sucursal_id = suc.id
          JOIN ref r ON r.producto_id = i.producto_id
          WHERE a.precio_lista BETWEEN r.ref * 0.5 AND r.ref * 2
        )
        SELECT suc.id, suc.nombre, suc.direccion, suc.localidad, suc.lat, suc.lng,
               suc.dist AS "distanciaM",
               c.id AS "cadenaId", c.nombre AS "cadenaNombre", c.slug AS "cadenaSlug",
               c.logo_url AS "cadenaLogo",
               coalesce(round(sum(p.cantidad * p.precio_lista), 2), 0)::float8 AS total,
               coalesce(round(sum(p.cantidad * p.con_promo), 2), 0)::float8 AS "totalConPromos",
               coalesce(array_agg(p.producto_id) FILTER (WHERE p.producto_id IS NOT NULL), '{}')
                 AS tiene
        FROM suc
        JOIN cadenas c ON c.id = suc.cadena_id
        LEFT JOIN precios p ON p.sucursal_id = suc.id
        GROUP BY suc.id, suc.nombre, suc.direccion, suc.localidad, suc.lat, suc.lng, suc.dist, c.id
        HAVING count(p.producto_id) > 0`)

      const [{ n }] = (await app.db
        .select({ n: sql<number>`count(*)::int` })
        .from(canastaItems)
        .where(eq(canastaItems.canastaId, id))) as [{ n: number }]
      const sucursales = rows
        .map(({ cadenaId, cadenaNombre, cadenaSlug, cadenaLogo, ...s }) => ({
          ...s,
          cadena: { id: cadenaId, nombre: cadenaNombre, slug: cadenaSlug, logoUrl: cadenaLogo },
        }))
        // Primero las que tienen más productos de la canasta, después la más barata.
        .sort((a, b) => b.tiene.length - a.tiene.length || a.total - b.total)
        .slice(0, limite)
      return { items: n, sucursales }
    },
  )

  // Vaciar: quita todos los productos (la canasta y su id siguen).
  app.delete(
    '/canastas/:id/items',
    { schema: { params: IdCanasta, response: { 200: Canasta, 404: RespuestaError } } },
    async (req, reply) => {
      const { id } = req.params
      const [c] = await app.db.select({ id: canastas.id }).from(canastas).where(eq(canastas.id, id))
      if (!c) return reply.code(404).send({ error: 'canasta_no_encontrada' })
      await app.db.delete(canastaItems).where(eq(canastaItems.canastaId, id))
      await app.db.update(canastas).set({ updatedAt: new Date() }).where(eq(canastas.id, id))
      return (await armar(id))!
    },
  )

  app.get(
    '/canastas/:id/evolucion',
    {
      schema: {
        params: IdCanasta,
        querystring: z.object({ dias: z.coerce.number().int().min(2).max(400).default(30) }),
        response: {
          200: z.object({
            desde: Fecha,
            hasta: Fecha,
            puntos: z.array(z.object({ fecha: Fecha, total: z.number() })),
            incluidos: z.number(),
            items: z.number(),
            variacion: z.number().nullable(),
            dias: z.number(),
            ipc: z.array(
              z.object({
                clave: z.string(),
                nombre: z.string(),
                mes: Fecha,
                variacionMensual: z.number().nullable(),
                /** La tasa mensual llevada a los mismos días que la canasta. */
                equivalente: z.number().nullable(),
              }),
            ),
            metodo: z.literal('proporcional'),
          }),
          404: RespuestaError,
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params
      const [c] = await app.db.select({ id: canastas.id }).from(canastas).where(eq(canastas.id, id))
      if (!c) return reply.code(404).send({ error: 'canasta_no_encontrada' })
      const hasta = await ultimaFecha(app.db)
      if (!hasta) return reply.code(404).send({ error: 'sin_datos' })
      const desde = restarDias(hasta, req.query.dias)

      const items = await app.db
        .select({ productoId: canastaItems.productoId, cantidad: canastaItems.cantidad })
        .from(canastaItems)
        .where(eq(canastaItems.canastaId, id))
      const cantidades = new Map(items.map((i) => [i.productoId, i.cantidad]))
      const precios = await preciosTipicosPorDia(app.db, [...cantidades.keys()], desde, hasta)
      const { puntos, incluidos } = serieCanasta(precios, cantidades)

      const primero = puntos[0]
      const ultimo = puntos.at(-1)
      const dias =
        primero && ultimo
          ? Math.round((Date.parse(ultimo.fecha) - Date.parse(primero.fecha)) / 86_400_000)
          : 0
      const variacion =
        primero && ultimo && primero.total > 0 ? ultimo.total / primero.total - 1 : null

      const ipc = (await ultimoIpc(app.db, ['alimentos', 'general'])).map((s) => {
        const m = s.meses[0]
        return {
          clave: s.clave,
          nombre: s.nombre,
          mes: m?.mes ?? hasta,
          variacionMensual: m?.variacionMensual ?? null,
          equivalente:
            m?.variacionMensual != null && dias > 0 ? proporcional(m.variacionMensual, dias) : null,
        }
      })

      return {
        desde: primero?.fecha ?? desde,
        hasta,
        puntos,
        incluidos: incluidos.length,
        items: items.length,
        variacion,
        dias,
        ipc,
        metodo: 'proporcional' as const,
      }
    },
  )
}
