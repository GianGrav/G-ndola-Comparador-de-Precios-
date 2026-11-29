import { asc, eq, inArray, sql } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { cadenas, precioCadenaActual, productos } from '../db/schema.js'
import {
  historialPorCadena,
  preciosEnFechas,
  restarDias,
  ultimaFecha,
  variacion,
} from '../queries/precios.js'
import { alternativasMasBaratas } from '../queries/alternativas.js'
import { Cadena, Fecha, RespuestaError } from '../schemas.js'

const POR_PAGINA = 20
const MAX_DIAS_HISTORIAL = 400
// Umbral de word_similarity de pg_trgm: 0.5 tolera un error de tipeo por palabra
// ("yrba playadito" encuentra "YERBA PLAYADITO") sin traer ruido.
const UMBRAL_SIMILITUD = 0.5

const ProductoResumen = z.object({
  id: z.number(),
  ean: z.string(),
  nombre: z.string(),
  marca: z.string().nullable(),
  cantidad: z.number().nullable(),
  unidad: z.string().nullable(),
  categoria: z.string().nullable(),
  precioDesde: z.number().nullable(),
  cadenas: z.number(),
})

const PrecioCadena = z.object({
  cadena: Cadena,
  min: z.number(),
  max: z.number(),
  mediana: z.number(),
  minConPromo: z.number(),
  sucursales: z.number(),
  /** Probable error de carga (migración 0007): se muestra, pero no cuenta. */
  dudoso: z.boolean(),
  referencia: z.number().nullable(),
})

const Alternativa = z.object({
  id: z.number(),
  ean: z.string(),
  nombre: z.string(),
  marca: z.string().nullable(),
  cantidad: z.number(),
  unidad: z.string(),
  precioTipico: z.number(),
  porUnidad: z.number(),
  cadenas: z.number(),
  ahorro: z.number(),
})

const IdParam = z.object({ id: z.coerce.number().int().positive() })

export const productosRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/productos',
    {
      schema: {
        querystring: z
          .object({
            q: z.string().trim().min(2).max(100).optional(),
            ean: z
              .string()
              .regex(/^\d{8,14}$/)
              .optional(),
            // Explorar por rubro: con `categoria` alcanza, sin texto.
            categoria: z
              .string()
              .regex(/^[a-z-]{2,30}$/)
              .optional(),
            // Filtros dentro de un rubro.
            subcategoria: z
              .string()
              .regex(/^[a-z-]{2,60}$/)
              .optional(),
            marca: z.string().trim().min(1).max(80).optional(),
            // `unidad`: más barato por kilo o litro (los que no tienen peso van al final).
            orden: z.enum(['relevancia', 'precio', 'cadenas', 'unidad']).default('relevancia'),
            page: z.coerce.number().int().min(1).max(50).default(1),
          })
          .refine((v) => v.q || v.ean || v.categoria, {
            message: 'Se requiere q, ean o categoria',
          }),
        response: {
          200: z.object({
            items: z.array(ProductoResumen),
            page: z.number(),
            hayMas: z.boolean(),
          }),
        },
      },
    },
    async (req) => {
      const { q, page, categoria, subcategoria, marca } = req.query
      // Una búsqueda que es solo dígitos se trata como EAN (lectores de código de barras).
      const ean = req.query.ean ?? (q && /^\d{8,14}$/.test(q) ? q.padStart(13, '0') : undefined)
      const condiciones = [
        ean
          ? sql`p.ean = ${ean.padStart(13, '0')}`
          : q
            ? sql`f_unaccent(lower(${q})) <% producto_texto_busqueda(p.nombre, p.marca)`
            : // Explorando una categoría se muestran solo productos con precio hoy.
              sql`EXISTS (SELECT 1 FROM precio_cadena_actual x WHERE x.producto_id = p.id)`,
      ]
      if (categoria) condiciones.push(sql`p.categoria = ${categoria}`)
      if (subcategoria) condiciones.push(sql`p.subcategoria = ${subcategoria}`)
      if (marca) condiciones.push(sql`upper(p.marca) = upper(${marca})`)
      const where = sql.join(condiciones, sql` AND `)

      // El orden se aplica sobre columnas ya calculadas (ver la consulta de abajo).
      const orden =
        req.query.orden === 'precio'
          ? sql`"precioDesde" ASC NULLS LAST, nombre`
          : req.query.orden === 'unidad'
            ? // Primero lo que venden 2+ cadenas: con una sola suele ser un peso mal cargado.
              sql`(cadenas >= 2) DESC, CASE WHEN unidad IN ('g', 'ml') AND cantidad > 0
                            -- Menos de $150 el kilo o litro es una presentación mal cargada.
                            AND "precioDesde" / cantidad * 1000 >= 150
                       THEN "precioDesde" / cantidad END ASC NULLS LAST,
                  "precioDesde" ASC NULLS LAST, nombre`
            : req.query.orden === 'cadenas' || (!q && !ean)
              ? // "Lo más vendido" aproximado: lo que tienen más cadenas.
                sql`cadenas DESC, nombre`
              : ean
                ? sql`id`
                : sql`sim DESC, cadenas DESC, nombre`

      // Mismo nombre y presentación con distinto EAN (cada cadena carga el suyo): se muestra una
      // sola vez, la versión que venden más cadenas.
      const rows = await app.db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(UMBRAL_SIMILITUD)}, true)`,
        )
        return tx.execute<z.infer<typeof ProductoResumen>>(sql`
          WITH lista AS (
            SELECT p.id, p.ean, p.nombre, p.marca, p.cantidad::float8 AS cantidad, p.unidad,
                   p.categoria,
                   -- "Desde": la sucursal más barata, salvo que esté por debajo de la mitad de la
                   -- mediana de su cadena (un $0,10 de una sucursal es un error de carga).
                   min(CASE WHEN pc.precio_min >= pc.precio_mediana * 0.5 THEN pc.precio_min
                            ELSE pc.precio_mediana END)::float8 AS "precioDesde",
                   count(pc.cadena_id)::int    AS cadenas,
                   ${q && !ean ? sql`word_similarity(f_unaccent(lower(${q})), producto_texto_busqueda(p.nombre, p.marca))` : sql`0`} AS sim,
                   regexp_replace(f_unaccent(lower(p.nombre)), '[^a-z0-9]', '', 'g')
                     || '|' || coalesce(p.cantidad::text, '') || coalesce(p.unidad, '') AS clave
            FROM productos p
            LEFT JOIN precio_cadena_confiable pc ON pc.producto_id = p.id AND NOT pc.dudoso
            WHERE ${where}
            GROUP BY p.id
          ),
          unicos AS (
            SELECT DISTINCT ON (clave) * FROM lista
            ORDER BY clave, cadenas DESC, "precioDesde" ASC NULLS LAST, id
          )
          SELECT id, ean, nombre, marca, cantidad, unidad, categoria, "precioDesde", cadenas
          FROM unicos
          ORDER BY ${orden}
          LIMIT ${POR_PAGINA + 1} OFFSET ${(page - 1) * POR_PAGINA}`)
      })
      const items = [...rows]
      return { items: items.slice(0, POR_PAGINA), page, hayMas: items.length > POR_PAGINA }
    },
  )

  // ¿En qué categorías está lo que busco? Para que una búsqueda dentro de una categoría que no
  // encuentra nada pueda decir "está en Bebidas" en vez de quedar en blanco.
  app.get(
    '/productos/categorias',
    {
      schema: {
        querystring: z.object({ q: z.string().trim().min(2).max(100) }),
        response: {
          200: z.object({
            items: z.array(
              z.object({ slug: z.string(), nombre: z.string(), productos: z.number() }),
            ),
          }),
        },
      },
    },
    async (req) => {
      const { q } = req.query
      const rows = await app.db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(UMBRAL_SIMILITUD)}, true)`,
        )
        return tx.execute<{ slug: string; nombre: string; productos: number }>(sql`
          SELECT c.slug, c.nombre, count(*)::int AS productos
          FROM productos p
          JOIN categorias c ON c.slug = p.categoria
          WHERE f_unaccent(lower(${q})) <% producto_texto_busqueda(p.nombre, p.marca)
            AND EXISTS (SELECT 1 FROM precio_cadena_actual x WHERE x.producto_id = p.id)
          GROUP BY c.slug, c.nombre, c.orden
          -- Primero donde está la coincidencia más fuerte ("coca cola" exacto es Bebidas),
          -- no donde hay más coincidencias sueltas ("coco", "cola" de pelo).
          ORDER BY max(word_similarity(f_unaccent(lower(${q})), producto_texto_busqueda(p.nombre, p.marca))) DESC,
                   count(*) DESC, c.orden
          LIMIT 6`)
      })
      return { items: [...rows] }
    },
  )

  app.get(
    '/productos/:id',
    {
      schema: {
        params: IdParam,
        response: {
          200: ProductoResumen.omit({ precioDesde: true, cadenas: true }).extend({
            imagenUrl: z.string().nullable(),
            fechaDatos: Fecha.nullable(),
            precios: z.array(PrecioCadena),
            variacion: z.object({
              d7: z.number().nullable(),
              d30: z.number().nullable(),
              d90: z.number().nullable(),
            }),
          }),
          404: RespuestaError,
        },
      },
    },
    async (req, reply) => {
      const [producto] = await app.db
        .select()
        .from(productos)
        .where(eq(productos.id, req.params.id))
      if (!producto) return reply.code(404).send({ error: 'producto_no_encontrado' })

      const precios = await app.db
        .select({
          cadena: {
            id: cadenas.id,
            nombre: cadenas.nombre,
            slug: cadenas.slug,
            logoUrl: cadenas.logoUrl,
          },
          min: precioCadenaActual.precioMin,
          max: precioCadenaActual.precioMax,
          mediana: precioCadenaActual.precioMediana,
          minConPromo: precioCadenaActual.precioMinPromo,
          sucursales: precioCadenaActual.sucursales,
        })
        .from(precioCadenaActual)
        .innerJoin(cadenas, eq(cadenas.id, precioCadenaActual.cadenaId))
        .where(eq(precioCadenaActual.productoId, producto.id))
        .orderBy(asc(precioCadenaActual.precioMin))
      const dudosos = new Map(
        [
          ...(await app.db.execute<{ cadenaId: number; referencia: number }>(sql`
            SELECT cadena_id AS "cadenaId", referencia::float8 AS referencia
            FROM precio_dudoso WHERE producto_id = ${producto.id}`)),
        ].map((d) => [d.cadenaId, d.referencia]),
      )
      // Los dudosos van al final: nunca encabezan como "el más barato".
      const preciosMarcados = precios
        .map((p) => ({
          ...p,
          dudoso: dudosos.has(p.cadena.id),
          referencia: dudosos.get(p.cadena.id) ?? null,
        }))
        .sort((a, b) => Number(a.dudoso) - Number(b.dudoso))

      const hoy = await ultimaFecha(app.db)
      let v = { d7: null as number | null, d30: null as number | null, d90: null as number | null }
      if (hoy) {
        const [f7, f30, f90] = [7, 30, 90].map((n) => restarDias(hoy, n)) as [
          string,
          string,
          string,
        ]
        const puntos = await preciosEnFechas(app.db, producto.id, [hoy, f7, f30, f90])
        v = {
          d7: variacion(puntos, f7, hoy),
          d30: variacion(puntos, f30, hoy),
          d90: variacion(puntos, f90, hoy),
        }
      }

      return {
        id: producto.id,
        ean: producto.ean,
        nombre: producto.nombre,
        marca: producto.marca,
        cantidad: producto.cantidad,
        unidad: producto.unidad,
        categoria: producto.categoria,
        imagenUrl: producto.imagenUrl,
        fechaDatos: hoy,
        precios: preciosMarcados,
        variacion: v,
      }
    },
  )

  app.get(
    '/productos/:id/alternativas',
    {
      schema: {
        params: IdParam,
        response: { 200: z.object({ items: z.array(Alternativa) }) },
      },
    },
    async (req) => ({ items: await alternativasMasBaratas(app.db, req.params.id) }),
  )

  app.get(
    '/productos/:id/historial',
    {
      schema: {
        params: IdParam,
        querystring: z.object({
          desde: Fecha.optional(),
          hasta: Fecha.optional(),
          cadena: z.string().max(80).optional(), // slug
        }),
        response: {
          200: z.object({
            productoId: z.number(),
            desde: Fecha,
            hasta: Fecha,
            series: z.array(
              z.object({
                cadena: Cadena,
                puntos: z.array(
                  z.object({
                    fecha: Fecha,
                    min: z.number(),
                    max: z.number(),
                    mediana: z.number(),
                    sucursales: z.number(),
                  }),
                ),
              }),
            ),
          }),
          400: RespuestaError,
          404: RespuestaError,
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params
      const [producto] = await app.db
        .select({ id: productos.id })
        .from(productos)
        .where(eq(productos.id, id))
      if (!producto) return reply.code(404).send({ error: 'producto_no_encontrado' })

      const hasta = req.query.hasta ?? (await ultimaFecha(app.db))
      if (!hasta) return reply.code(404).send({ error: 'sin_datos' })
      const desde = req.query.desde ?? restarDias(hasta, 90)
      if (desde > hasta) return reply.code(400).send({ error: 'desde_posterior_a_hasta' })
      if (restarDias(hasta, MAX_DIAS_HISTORIAL) > desde) {
        return reply.code(400).send({ error: `rango_maximo_${MAX_DIAS_HISTORIAL}_dias` })
      }

      let cadenaId: number | undefined
      if (req.query.cadena) {
        const [c] = await app.db
          .select({ id: cadenas.id })
          .from(cadenas)
          .where(eq(cadenas.slug, req.query.cadena))
        if (!c) return reply.code(404).send({ error: 'cadena_no_encontrada' })
        cadenaId = c.id
      }

      const puntos = await historialPorCadena(app.db, id, desde, hasta, cadenaId)
      const ids = [...new Set(puntos.map((p) => p.cadenaId))]
      const info = ids.length
        ? await app.db
            .select({
              id: cadenas.id,
              nombre: cadenas.nombre,
              slug: cadenas.slug,
              logoUrl: cadenas.logoUrl,
            })
            .from(cadenas)
            .where(inArray(cadenas.id, ids))
        : []

      const series = info
        .map((cadena) => ({
          cadena,
          puntos: puntos
            .filter((p) => p.cadenaId === cadena.id)
            .map(({ fecha, min, max, mediana, sucursales }) => ({
              fecha,
              min,
              max,
              mediana,
              sucursales,
            })),
        }))
        .sort((a, b) => a.cadena.nombre.localeCompare(b.cadena.nombre))
      return { productoId: id, desde, hasta, series }
    },
  )
}
