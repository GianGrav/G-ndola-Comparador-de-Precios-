import { and, eq, inArray } from 'drizzle-orm'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { cadenas, precioActual, productos, sucursales } from '../db/schema.js'
import { Cadena, ListaIds } from '../schemas.js'

const Respuesta = z.object({
  productos: z.array(z.object({ id: z.number(), nombre: z.string() })),
  sucursales: z.array(
    z.object({
      id: z.number(),
      nombre: z.string(),
      direccion: z.string().nullable(),
      cadena: Cadena,
      total: z.number(),
      totalConPromos: z.number(),
      faltantes: z.number(),
    }),
  ),
  precios: z.array(
    z.object({
      productoId: z.number(),
      sucursalId: z.number(),
      precioLista: z.number(),
      precioPromo: z.number().nullable(),
      promoDesc: z.string().nullable(),
      desde: z.string(),
    }),
  ),
})

/**
 * Matriz de precios vigentes productos × sucursales, con el total por sucursal.
 * `faltantes` cuenta los productos que esa sucursal no informa: un total con faltantes no es
 * comparable con uno completo.
 */
export const compararRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/comparar',
    {
      schema: {
        querystring: z.object({ productos: ListaIds(50), sucursales: ListaIds(50) }),
        response: { 200: Respuesta },
      },
    },
    async (req) => {
      const { productos: idsProd, sucursales: idsSuc } = req.query
      const [prods, sucs, precios] = await Promise.all([
        app.db
          .select({ id: productos.id, nombre: productos.nombre })
          .from(productos)
          .where(inArray(productos.id, idsProd)),
        app.db
          .select({
            id: sucursales.id,
            nombre: sucursales.nombre,
            direccion: sucursales.direccion,
            cadena: {
              id: cadenas.id,
              nombre: cadenas.nombre,
              slug: cadenas.slug,
              logoUrl: cadenas.logoUrl,
            },
          })
          .from(sucursales)
          .innerJoin(cadenas, eq(cadenas.id, sucursales.cadenaId))
          .where(inArray(sucursales.id, idsSuc)),
        app.db
          .select({
            productoId: precioActual.productoId,
            sucursalId: precioActual.sucursalId,
            precioLista: precioActual.precioLista,
            precioPromo: precioActual.precioPromo1,
            promoDesc: precioActual.promo1Desc,
            desde: precioActual.desde,
          })
          .from(precioActual)
          .where(
            and(
              inArray(precioActual.productoId, idsProd),
              inArray(precioActual.sucursalId, idsSuc),
            ),
          ),
      ])

      const sucursalesConTotal = sucs.map((s) => {
        const propios = precios.filter((p) => p.sucursalId === s.id)
        const total = propios.reduce((acc, p) => acc + p.precioLista, 0)
        const totalConPromos = propios.reduce(
          (acc, p) => acc + Math.min(p.precioLista, p.precioPromo ?? Infinity),
          0,
        )
        return {
          ...s,
          total: Math.round(total * 100) / 100,
          totalConPromos: Math.round(totalConPromos * 100) / 100,
          faltantes: prods.length - propios.length,
        }
      })
      sucursalesConTotal.sort((a, b) => a.faltantes - b.faltantes || a.total - b.total)
      return { productos: prods, sucursales: sucursalesConTotal, precios }
    },
  )
}
