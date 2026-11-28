'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { ApiError, canastaApi, type Canasta } from '@/lib/api'

const CLAVE = 'gondola-canasta'

interface Valor {
  /** null mientras se lee localStorage; undefined si no hay canasta. */
  canasta: Canasta | null | undefined
  cargando: boolean
  error: string | null
  cantidadDe: (productoId: number) => number
  poner: (productoId: number, cantidad: number) => Promise<void>
  quitar: (productoId: number) => Promise<void>
  renombrar: (nombre: string) => Promise<void>
  vaciar: () => Promise<void>
  /** Cambia un producto por otro (alternativa más barata) con la misma cantidad. */
  reemplazar: (viejo: number, nuevo: number, cantidad: number) => Promise<void>
}

const Ctx = createContext<Valor | null>(null)

/**
 * Canasta del navegador. Sin login: el id vive en localStorage y se crea la canasta recién al
 * agregar el primer producto. Las escrituras son optimistas en la cantidad (la UI responde ya)
 * y después se reemplaza todo con lo que devuelve la API (totales recalculados).
 */
export function CanastaProvider({ children }: { children: ReactNode }) {
  const [canasta, setCanasta] = useState<Canasta | null | undefined>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = localStorage.getItem(CLAVE)
    if (!id) {
      setCanasta(undefined)
      return
    }
    canastaApi
      .obtener(id)
      .then(setCanasta)
      .catch((e: unknown) => {
        // La canasta ya no existe (base reiniciada): empezamos de cero.
        if (e instanceof ApiError && e.status === 404) localStorage.removeItem(CLAVE)
        setCanasta(undefined)
      })
  }, [])

  const ejecutar = useCallback(async (op: () => Promise<Canasta>) => {
    setCargando(true)
    setError(null)
    try {
      const nueva = await op()
      localStorage.setItem(CLAVE, nueva.id)
      setCanasta(nueva)
    } catch {
      setError('No pudimos guardar el cambio. Probá de nuevo.')
    } finally {
      setCargando(false)
    }
  }, [])

  const poner = useCallback(
    async (productoId: number, cantidad: number) => {
      const actual = canasta
      if (actual) {
        setCanasta({
          ...actual,
          items: actual.items.map((i) => (i.productoId === productoId ? { ...i, cantidad } : i)),
        })
        await ejecutar(() => canastaApi.ponerItem(actual.id, productoId, cantidad))
      } else {
        await ejecutar(() => canastaApi.crear([{ productoId, cantidad }]))
      }
    },
    [canasta, ejecutar],
  )

  const quitar = useCallback(
    async (productoId: number) => {
      const actual = canasta
      if (!actual) return
      setCanasta({ ...actual, items: actual.items.filter((i) => i.productoId !== productoId) })
      await ejecutar(() => canastaApi.quitarItem(actual.id, productoId))
    },
    [canasta, ejecutar],
  )

  const renombrar = useCallback(
    async (nombre: string) => {
      if (canasta) await ejecutar(() => canastaApi.renombrar(canasta.id, nombre))
    },
    [canasta, ejecutar],
  )

  const vaciar = useCallback(async () => {
    const actual = canasta
    if (!actual) return
    setCanasta({ ...actual, items: [], total: 0, porCadena: [] })
    await ejecutar(() => canastaApi.vaciar(actual.id))
  }, [canasta, ejecutar])

  const reemplazar = useCallback(
    async (viejo: number, nuevo: number, cantidad: number) => {
      const actual = canasta
      if (!actual) return
      setCanasta({ ...actual, items: actual.items.filter((i) => i.productoId !== viejo) })
      await ejecutar(async () => {
        await canastaApi.quitarItem(actual.id, viejo)
        return canastaApi.ponerItem(actual.id, nuevo, cantidad)
      })
    },
    [canasta, ejecutar],
  )

  const valor = useMemo<Valor>(
    () => ({
      canasta,
      cargando,
      error,
      cantidadDe: (id) => canasta?.items.find((i) => i.productoId === id)?.cantidad ?? 0,
      poner,
      quitar,
      renombrar,
      vaciar,
      reemplazar,
    }),
    [canasta, cargando, error, poner, quitar, renombrar, vaciar, reemplazar],
  )
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useCanasta() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useCanasta fuera de CanastaProvider')
  return v
}
