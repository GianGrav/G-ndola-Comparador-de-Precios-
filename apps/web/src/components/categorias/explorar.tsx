'use client'

import { CircleNotch } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { AgregarACanasta } from '@/components/canasta/agregar'
import { Price } from '@/components/ui/price'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type OrdenExplorar, type ProductoResumen } from '@/lib/api'
import { formatoPresentacion, marcaLegible, nombreLegible, precioPorUnidad } from '@/lib/format'
import { spring } from '@/lib/motion'

const ORDENES = [
  { value: 'cadenas', label: 'Más comunes' },
  { value: 'precio', label: 'Más baratos' },
] as const

/** Lista de productos de un rubro, con orden y "ver más". */
export function Explorar({ categoria }: { categoria: string }) {
  const [orden, setOrden] = useState<OrdenExplorar>('cadenas')
  const [items, setItems] = useState<ProductoResumen[] | null>(null)
  const [pagina, setPagina] = useState(1)
  const [hayMas, setHayMas] = useState(false)
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    const ctrl = new AbortController()
    setItems(null)
    setPagina(1)
    api
      .explorar(categoria, orden, 1, ctrl.signal)
      .then((r) => {
        setItems(r.items)
        setHayMas(r.hayMas)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [categoria, orden])

  const verMas = async () => {
    setCargando(true)
    try {
      const r = await api.explorar(categoria, orden, pagina + 1)
      setItems((prev) => [...(prev ?? []), ...r.items])
      setHayMas(r.hayMas)
      setPagina((p) => p + 1)
    } finally {
      setCargando(false)
    }
  }

  return (
    <div>
      <Segmented
        label="Ordenar"
        options={ORDENES}
        value={orden}
        onChange={setOrden}
        className="mb-4"
      />
      {items === null ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-ink-2 text-sm">No hay productos con precio hoy en este rubro.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((p, i) => (
            <motion.li
              key={p.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring.smooth, delay: Math.min(i % 20, 10) * 0.015 }}
              className="glass relative flex items-center gap-3 rounded-card py-2 pr-3 pl-4"
            >
              <Link href={`/producto/${p.id}`} scroll={false} className="min-w-0 flex-1 py-1">
                <motion.p
                  layoutId={`nombre-${p.id}`}
                  className="truncate font-medium tracking-[-0.01em]"
                >
                  {nombreLegible(p.nombre, p.marca)}
                </motion.p>
                <p className="text-ink-3 truncate text-xs">
                  {[marcaLegible(p.marca), formatoPresentacion(p.cantidad, p.unidad)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </Link>
              {p.precioDesde != null && (
                <div className="shrink-0 text-right">
                  <Price value={p.precioDesde} size="sm" />
                  <p className="text-ink-3 num text-[11px]">
                    {precioPorUnidad(p.precioDesde, p.cantidad, p.unidad) ??
                      `${p.cadenas} ${p.cadenas === 1 ? 'cadena' : 'cadenas'}`}
                  </p>
                </div>
              )}
              <AgregarACanasta productoId={p.id} variante="compacto" />
            </motion.li>
          ))}
        </ul>
      )}
      {hayMas && items && (
        <button
          type="button"
          onClick={verMas}
          disabled={cargando}
          className="bg-fill hover:bg-fill-2 mx-auto mt-6 flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors"
        >
          {cargando && <CircleNotch size={16} className="animate-spin" />}
          Ver más
        </button>
      )}
    </div>
  )
}
