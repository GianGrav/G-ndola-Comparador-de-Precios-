import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { buildApp, type App } from '../src/app.js'
import { createDb } from '../src/db/client.js'
import { migrar, urlTest } from './db.js'
import { HOY, ids, sembrar } from './seed.js'

/*
 * Precios del seed (ver seed.ts):
 * - Yerba: Disco tiene dos sucursales (Obelisco 2500 → 2750 el 25/11, La Plata 2600) y DIA 2400.
 *   Mediana por cadena hoy: Disco 2675, DIA 2400 → precio típico = mediana(2675, 2400) = 2537,5.
 *   Antes del 25: Disco 2550, DIA 2400 → típico 2475.
 * - Leche: solo Disco Obelisco, 1200.
 */
let app: App
let cerrar: () => Promise<void>

beforeAll(async () => {
  const url = await urlTest()
  const sql = postgres(url, { max: 1, onnotice: () => {} })
  await migrar(sql)
  await sembrar(sql)
  await sql.end()
  const { db, close } = createDb(url)
  app = await buildApp({ db })
  cerrar = close
})

afterAll(async () => {
  await app?.close()
  await cerrar?.()
})

const req = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  app.inject({ method, url, payload })

async function nuevaCanasta() {
  const r = await req('POST', '/canastas', {
    items: [
      { productoId: ids.yerba, cantidad: 2 },
      { productoId: ids.leche, cantidad: 1 },
    ],
  })
  expect(r.statusCode).toBe(201)
  return r.json()
}

describe('canastas', () => {
  it('calcula el total con precio típico y el total por cadena', async () => {
    const c = await nuevaCanasta()
    expect(c.nombre).toBe('Mi canasta')
    expect(c.fechaDatos).toBe(HOY)
    expect(c.total).toBe(2 * 2537.5 + 1200)
    expect(c.items.map((i: { precioTipico: number }) => i.precioTipico)).toEqual([2537.5, 1200])
    // Disco tiene todo; DIA no tiene leche, así que va después aunque sea más barata.
    expect(c.porCadena).toEqual([
      expect.objectContaining({
        cadena: expect.objectContaining({ slug: 'disco' }),
        total: 6550,
        faltantes: 0,
      }),
      expect.objectContaining({
        cadena: expect.objectContaining({ slug: 'supermercados-dia' }),
        total: 4800,
        faltantes: 1,
      }),
    ])
    // Precio de cada cadena por producto, del más barato al más caro, y el rubro.
    expect(c.items[0].precios).toEqual([
      { cadenaId: 2, precio: 2400 },
      { cadenaId: 1, precio: 2675 },
    ])
    expect(c.items[0].categoria).toBe('almacen')
  })

  it('calcula la canasta en las sucursales cercanas, con sus precios', async () => {
    const { id } = await nuevaCanasta()
    // Cerca del Obelisco: Disco Obelisco tiene todo; DIA Congreso solo la yerba.
    const r = await req('GET', `/canastas/${id}/cerca?lat=-34.605&lng=-58.385&radio=2000`)
    expect(r.statusCode).toBe(200)
    const { items, sucursales } = r.json()
    expect(items).toBe(2)
    expect(sucursales.map((s: { nombre: string }) => s.nombre)).toEqual([
      'Disco Obelisco',
      'DIA Congreso',
    ])
    expect(sucursales[0]).toMatchObject({ total: 2 * 2750 + 1200, totalConPromos: 2 * 2600 + 1200 })
    expect(sucursales[1]).toMatchObject({ total: 2 * 2400, tiene: [ids.yerba] })
    expect(sucursales[0].distanciaM).toBeLessThan(1000)
  })

  it('no sugiere alternativas si no hay parecidos más baratos', async () => {
    const { id } = await nuevaCanasta()
    const r = await req('GET', `/canastas/${id}/alternativas`)
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ items: [] })
  })

  it('vacía la canasta sin perder el id', async () => {
    const { id } = await nuevaCanasta()
    const r = await req('DELETE', `/canastas/${id}/items`)
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ id, items: [], total: 0 })
  })

  it('agrega, cambia cantidad, quita y renombra', async () => {
    const { id } = await nuevaCanasta()
    let r = await req('POST', `/canastas/${id}/items`, { productoId: ids.leche, cantidad: 3 })
    expect(r.json().total).toBe(2 * 2537.5 + 3 * 1200)

    r = await req('DELETE', `/canastas/${id}/items/${ids.yerba}`)
    expect(r.json().items.map((i: { productoId: number }) => i.productoId)).toEqual([ids.leche])

    r = await req('PATCH', `/canastas/${id}`, { nombre: 'La del mes' })
    expect(r.json().nombre).toBe('La del mes')
    expect((await req('GET', `/canastas/${id}`)).json().nombre).toBe('La del mes')
  })

  it('valida ids y productos', async () => {
    expect((await req('GET', '/canastas/no-es-uuid')).statusCode).toBe(400)
    expect((await req('GET', '/canastas/00000000-0000-4000-8000-000000000000')).statusCode).toBe(
      404,
    )
    const r = await req('POST', '/canastas', { items: [{ productoId: 999, cantidad: 1 }] })
    expect(r.statusCode).toBe(400)
    const { id } = await nuevaCanasta()
    expect(
      (await req('POST', `/canastas/${id}/items`, { productoId: ids.leche, cantidad: 0 }))
        .statusCode,
    ).toBe(400)
  })

  it('arma la evolución y la compara con el IPC de forma proporcional', async () => {
    const { id } = await nuevaCanasta()
    const r = await req('GET', `/canastas/${id}/evolucion?dias=7`)
    expect(r.statusCode).toBe(200)
    const e = r.json()
    expect(e).toMatchObject({ desde: '2026-11-20', hasta: HOY, dias: 7, incluidos: 2, items: 2 })
    expect(e.puntos[0]).toEqual({ fecha: '2026-11-20', total: 2 * 2475 + 1200 })
    expect(e.puntos.at(-1)).toEqual({ fecha: HOY, total: 2 * 2537.5 + 1200 })
    expect(e.variacion).toBeCloseTo(6275 / 6150 - 1, 6)

    const alimentos = e.ipc.find((s: { clave: string }) => s.clave === 'alimentos')
    expect(alimentos).toMatchObject({ mes: '2026-10-01' })
    expect(alimentos.variacionMensual).toBeCloseTo(0.02, 6)
    expect(alimentos.equivalente).toBeCloseTo(Math.pow(1.02, 7 / 30.44) - 1, 6)
  })
})

describe('GET /ipc', () => {
  it('devuelve variación mensual por serie', async () => {
    const r = await req('GET', '/ipc?series=alimentos&desde=2026-09-01')
    expect(r.statusCode).toBe(200)
    const [serie] = r.json().series
    expect(serie.clave).toBe('alimentos')
    expect(serie.meses.map((m: { mes: string }) => m.mes)).toEqual(['2026-09-01', '2026-10-01'])
    expect(serie.meses[1].variacionMensual).toBeCloseTo(0.02, 6)
  })

  it('rechaza series desconocidas', async () => {
    expect((await req('GET', '/ipc?series=dolar')).statusCode).toBe(400)
  })
})
