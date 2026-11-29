import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { buildApp, type App } from '../src/app.js'
import { createDb } from '../src/db/client.js'
import { migrar, urlTest } from './db.js'
import { HOY, OBELISCO, ids, sembrar } from './seed.js'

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

const get = (url: string) => app.inject({ method: 'GET', url })

describe('GET /health', () => {
  it('informa la última ingesta', async () => {
    const r = await get('/health')
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({
      status: 'ok',
      db: 'ok',
      ultimaIngestaOk: HOY,
      ultimaIngesta: { fecha: HOY, estado: 'ok', filasCambios: 1 },
    })
  })
})

describe('GET /productos', () => {
  it('encuentra con errores de tipeo y sin tildes', async () => {
    const r = await get('/productos?q=yrba%20playadito')
    expect(r.statusCode).toBe(200)
    const { items } = r.json()
    expect(items[0]).toMatchObject({ id: ids.yerba, precioDesde: 2400, cadenas: 2 })
    expect((await get('/productos?q=serenisima')).json().items[0].id).toBe(ids.leche)
  })

  it('busca por EAN, también si llega como q', async () => {
    for (const url of ['/productos?ean=7790000000035', '/productos?q=7790000000035']) {
      expect((await get(url)).json().items.map((p: { id: number }) => p.id)).toEqual([ids.leche])
    }
  })

  it('exige q o ean válidos', async () => {
    expect((await get('/productos')).statusCode).toBe(400)
    expect((await get('/productos?q=a')).statusCode).toBe(400)
    expect((await get('/productos?ean=12ab')).statusCode).toBe(400)
  })
})

describe('GET /productos/:id', () => {
  it('devuelve precios por cadena ordenados y la variación', async () => {
    const r = await get(`/productos/${ids.yerba}`)
    expect(r.statusCode).toBe(200)
    const body = r.json()
    expect(body.fechaDatos).toBe(HOY)
    expect(body.precios.map((p: { cadena: { slug: string } }) => p.cadena.slug)).toEqual([
      'supermercados-dia',
      'disco',
    ])
    // Disco: Obelisco 2750 y La Plata 2600
    expect(body.precios[1]).toMatchObject({
      min: 2600,
      max: 2750,
      minConPromo: 2600,
      sucursales: 2,
    })
    // Hace 7 días: Disco mediana 2550 → 2675 (+4.9%), DIA 2400 → 2400 (0%). Promedio: +2.45%
    expect(body.variacion.d7).toBeCloseTo(0.0245, 4)
    expect(body.variacion.d30).toBeNull() // no hay datos de hace 30 días
  })

  it('404 si no existe', async () => {
    expect((await get('/productos/999')).statusCode).toBe(404)
    expect((await get('/productos/abc')).statusCode).toBe(400)
  })
})

describe('GET /productos/:id/historial', () => {
  it('reconstruye la serie diaria desde los cambios', async () => {
    const r = await get(
      `/productos/${ids.yerba}/historial?desde=2026-11-23&hasta=${HOY}&cadena=disco`,
    )
    expect(r.statusCode).toBe(200)
    const { series } = r.json()
    expect(series).toHaveLength(1)
    const medianas = series[0].puntos.map((p: { fecha: string; mediana: number }) => [
      p.fecha,
      p.mediana,
    ])
    expect(medianas).toEqual([
      ['2026-11-23', 2550],
      ['2026-11-24', 2550],
      ['2026-11-25', 2675],
      ['2026-11-26', 2675],
      ['2026-11-27', 2675],
    ])
  })

  it('valida el rango y la cadena', async () => {
    expect(
      (await get(`/productos/${ids.yerba}/historial?desde=${HOY}&hasta=2026-11-01`)).statusCode,
    ).toBe(400)
    expect((await get(`/productos/${ids.yerba}/historial?desde=2024-01-01`)).statusCode).toBe(400)
    expect((await get(`/productos/${ids.yerba}/historial?cadena=nope`)).statusCode).toBe(404)
  })
})

describe('GET /sucursales/cercanas', () => {
  it('ordena por distancia y respeta el radio', async () => {
    const r = await get(`/sucursales/cercanas?lat=${OBELISCO.lat}&lng=${OBELISCO.lng}&radio=2000`)
    expect(r.statusCode).toBe(200)
    const { items } = r.json()
    expect(items.map((s: { id: number }) => s.id)).toEqual([ids.sucObelisco, ids.sucCongreso])
    expect(items[0].distanciaM).toBeLessThan(items[1].distanciaM)
    expect(items[0].cadena.slug).toBe('disco')
  })
})

describe('GET /comparar', () => {
  it('calcula totales y marca faltantes', async () => {
    const r = await get(
      `/comparar?productos=${ids.yerba},${ids.leche}&sucursales=${ids.sucObelisco},${ids.sucCongreso}`,
    )
    expect(r.statusCode).toBe(200)
    const { sucursales } = r.json()
    expect(sucursales[0]).toMatchObject({
      id: ids.sucObelisco,
      total: 3950,
      totalConPromos: 3800,
      faltantes: 0,
    })
    expect(sucursales[1]).toMatchObject({ id: ids.sucCongreso, total: 2400, faltantes: 1 })
  })

  it('valida las listas de ids', async () => {
    expect((await get('/comparar?productos=a&sucursales=1')).statusCode).toBe(400)
    expect((await get('/comparar?productos=1')).statusCode).toBe(400)
  })
})

describe('GET /mercado', () => {
  it('devuelve el resumen con la fecha base real', async () => {
    const r = await get('/mercado')
    expect(r.statusCode).toBe(200)
    const body = r.json()
    // La primera corrida cargada es del 26: con menos de 7 días, la base es esa.
    expect(body).toMatchObject({ periodo: '7', hoy: HOY, base: '2026-11-26' })
    expect(body.resumen).toMatchObject({ precios: 4, productos: 2, cadenas: 2 })
  })

  it('no rankea productos con menos de 3 comercios', async () => {
    const body = (await get('/mercado?categoria=todos')).json()
    expect(body.subieron).toEqual([])
    expect(body.bajaron).toEqual([])
  })

  it('valida el período', async () => {
    expect((await get('/mercado?periodo=15')).statusCode).toBe(400)
  })
})

describe('categorías', () => {
  it('lista los rubros con productos con precio', async () => {
    const { items } = (await get('/categorias')).json()
    const almacen = items.find((c: { slug: string }) => c.slug === 'almacen')
    // La yerba se categoriza como almacén al migrar; la leche, como lácteos.
    expect(almacen).toMatchObject({ nombre: 'Almacén', super: true, productos: 1 })
    expect(items.find((c: { slug: string }) => c.slug === 'tecnologia').super).toBe(false)
  })

  it('explora por categoría sin texto de búsqueda', async () => {
    const r = await get('/productos?categoria=lacteos')
    expect(r.statusCode).toBe(200)
    expect(r.json().items.map((p: { id: number }) => p.id)).toEqual([ids.leche])
    expect((await get('/productos?categoria=lacteos&q=yerba')).json().items).toEqual([])
  })

  it('filtra por subrubro y marca', async () => {
    const sub = (await get('/productos?categoria=almacen&subcategoria=almacen-infusiones')).json()
    expect(sub.items.map((p: { id: number }) => p.id)).toEqual([ids.yerba])
    const otra = await get('/productos?categoria=almacen&subcategoria=almacen-aceites')
    expect(otra.json().items).toEqual([])
    const marca = await get('/productos?categoria=almacen&marca=playadito&orden=unidad')
    expect(marca.json().items.map((p: { id: number }) => p.id)).toEqual([ids.yerba])
  })

  it('marca la ficha sin precios dudosos (hacen falta 3+ cadenas para juzgar)', async () => {
    const { precios } = (await get(`/productos/${ids.yerba}`)).json()
    expect(precios.every((p: { dudoso: boolean }) => !p.dudoso)).toBe(true)
    expect((await get(`/productos/${ids.yerba}/alternativas`)).json()).toEqual({ items: [] })
  })

  it('arma el índice por rubro', async () => {
    const r = await get('/mercado/categorias?periodo=7')
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ periodo: '7', super: { productos: 0 }, rubros: [] })
  })

  it('dice en qué categorías aparece una búsqueda', async () => {
    const r = await get('/productos/categorias?q=yerba')
    expect(r.statusCode).toBe(200)
    expect(r.json().items).toEqual([{ slug: 'almacen', nombre: 'Almacén', productos: 1 }])
    expect((await get('/productos/categorias?q=heladera')).json().items).toEqual([])
    expect((await get('/productos/categorias?q=y')).statusCode).toBe(400)
  })

  it('detalla un rubro con subrubros y marcas', async () => {
    const r = await get('/categorias/lacteos')
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({
      slug: 'lacteos',
      productos: 1,
      subcategorias: [{ slug: 'lacteos-leches', nombre: 'Leches', productos: 1 }],
    })
    expect((await get('/categorias/no-existe')).statusCode).toBe(404)
  })
})
