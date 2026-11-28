import type { ItemCanasta } from './api'

/**
 * Cuentas de la canasta que se hacen en el navegador a partir del precio de cada producto en
 * cada cadena (viene con la canasta). Sin ida y vuelta a la API al cambiar de vista.
 */

export const precioEn = (item: ItemCanasta, cadenaId: number) =>
  item.precios.find((p) => p.cadenaId === cadenaId)?.precio ?? null

export const masBarato = (item: ItemCanasta) => item.precios[0] ?? null

export interface TotalCadena {
  cadenaId: number
  total: number
  /** Productos con precio en alguna cadena que esta no tiene. */
  faltan: ItemCanasta[]
}

/** Total en cada cadena. Primero las que tienen todo, después por precio. */
export function totalesPorCadena(items: ItemCanasta[]): TotalCadena[] {
  const conPrecio = items.filter((i) => i.precios.length > 0)
  const ids = new Set(conPrecio.flatMap((i) => i.precios.map((p) => p.cadenaId)))
  return [...ids]
    .map((cadenaId) => {
      let total = 0
      const faltan: ItemCanasta[] = []
      for (const i of conPrecio) {
        const p = precioEn(i, cadenaId)
        if (p == null) faltan.push(i)
        else total += p * i.cantidad
      }
      return { cadenaId, total: redondear(total), faltan }
    })
    .sort((a, b) => a.faltan.length - b.faltan.length || a.total - b.total)
}

export interface Combinacion {
  cadenas: { cadenaId: number; items: ItemCanasta[]; total: number }[]
  total: number
}

/**
 * La mejor forma de comprar todo yendo a dos cadenas: cada producto en la más barata de las
 * dos. Más de dos ya no es práctico. Null si ningún par tiene todo.
 */
export function mejorPar(items: ItemCanasta[]): Combinacion | null {
  const conPrecio = items.filter((i) => i.precios.length > 0)
  if (conPrecio.length < 2) return null
  const ids = [...new Set(conPrecio.flatMap((i) => i.precios.map((p) => p.cadenaId)))]
  let mejor: Combinacion | null = null
  for (let x = 0; x < ids.length; x++) {
    for (let y = x + 1; y < ids.length; y++) {
      const a = ids[x]!
      const b = ids[y]!
      const enA: ItemCanasta[] = []
      const enB: ItemCanasta[] = []
      let totalA = 0
      let totalB = 0
      let completo = true
      for (const i of conPrecio) {
        const pa = precioEn(i, a)
        const pb = precioEn(i, b)
        if (pa == null && pb == null) {
          completo = false
          break
        }
        if (pb == null || (pa != null && pa <= pb)) {
          enA.push(i)
          totalA += pa! * i.cantidad
        } else {
          enB.push(i)
          totalB += pb * i.cantidad
        }
      }
      if (!completo || enA.length === 0 || enB.length === 0) continue
      const total = redondear(totalA + totalB)
      if (!mejor || total < mejor.total) {
        mejor = {
          total,
          cadenas: [
            { cadenaId: a, items: enA, total: redondear(totalA) },
            { cadenaId: b, items: enB, total: redondear(totalB) },
          ].sort((m, n) => n.items.length - m.items.length),
        }
      }
    }
  }
  return mejor
}

/** Agrupa por rubro respetando el orden de los rubros. */
export function porRubro(items: ItemCanasta[], orden: string[]) {
  const grupos = new Map<string, ItemCanasta[]>()
  for (const i of items) {
    const k = i.categoria ?? 'otros'
    grupos.set(k, [...(grupos.get(k) ?? []), i])
  }
  const pos = (k: string) => (orden.indexOf(k) === -1 ? 999 : orden.indexOf(k))
  return [...grupos].sort(([a], [b]) => pos(a) - pos(b))
}

const redondear = (v: number) => Math.round(v * 100) / 100
