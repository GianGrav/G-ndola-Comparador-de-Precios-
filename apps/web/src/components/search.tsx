'use client'

import { MagnifyingGlass, Barcode, CircleNotch } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'

import { AgregarACanasta } from '@/components/canasta/agregar'
import { LineaProducto } from '@/components/ui/linea-producto'
import { Price } from '@/components/ui/price'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type ProductoResumen } from '@/lib/api'
import { nombreLegible } from '@/lib/format'
import { spring } from '@/lib/motion'

const SUGERENCIAS = ['Yerba', 'Leche entera', 'Aceite girasol', 'Fideos', 'Café']

type Estado =
  | { tipo: 'vacio' }
  | { tipo: 'cargando' }
  | { tipo: 'ok'; items: ProductoResumen[] }
  | { tipo: 'error' }

/**
 * Búsqueda estilo Spotlight: un campo grande, resultados en vivo debajo, ⌘K / Ctrl+K para
 * enfocar y navegación con flechas. Tolera errores de tipeo (lo resuelve pg_trgm en la API).
 */
export function Search() {
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState<Estado>({ tipo: 'vacio' })
  const [indice, setIndice] = useState(0)
  const [reintento, setReintento] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const listaId = useId()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const texto = q.trim()
    if (texto.length < 2) {
      setEstado({ tipo: 'vacio' })
      return
    }
    setEstado((e) => (e.tipo === 'ok' ? e : { tipo: 'cargando' }))
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      api
        .buscar(texto, ctrl.signal)
        .then((r) => {
          setEstado({ tipo: 'ok', items: r.items })
          setIndice(0)
        })
        .catch((err: unknown) => {
          if ((err as Error).name !== 'AbortError') setEstado({ tipo: 'error' })
        })
    }, 160)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q, reintento])

  const items = estado.tipo === 'ok' ? estado.items : []
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!items.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setIndice((i) => (i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length)
    } else if (e.key === 'Enter') {
      const it = items[indice]
      if (it) router.push(`/producto/${it.id}`, { scroll: false })
    } else if (e.key === 'Escape') {
      setQ('')
    }
  }

  const esEan = /^\d{6,}$/.test(q.trim())
  const buscando = estado.tipo === 'cargando'

  return (
    <div className="w-full">
      <div className="relative glass rounded-panel flex items-center gap-3 px-5 py-4 focus-within:shadow-[inset_0_0_0_1.5px_var(--accent),var(--glass-shadow)]">
        {esEan ? (
          <Barcode size={24} weight="light" className="text-ink-2 shrink-0" />
        ) : (
          <MagnifyingGlass size={24} weight="light" className="text-ink-2 shrink-0" />
        )}
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Producto, marca o código"
          aria-label="Buscar productos"
          role="combobox"
          aria-expanded={items.length > 0}
          aria-controls={listaId}
          aria-activedescendant={items.length ? `${listaId}-${indice}` : undefined}
          autoComplete="off"
          spellCheck={false}
          className="placeholder:text-ink-3 min-w-0 flex-1 bg-transparent text-xl tracking-[-0.01em] outline-none sm:text-2xl"
        />
        {buscando ? (
          <CircleNotch size={20} className="text-ink-3 shrink-0 animate-spin" />
        ) : (
          <kbd className="text-ink-3 border-hairline hidden shrink-0 rounded-md border px-1.5 py-0.5 font-sans text-xs sm:block">
            Ctrl K
          </kbd>
        )}
      </div>

      {estado.tipo === 'vacio' && (
        <div className="mt-4 flex flex-wrap gap-2 px-1">
          {SUGERENCIAS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setQ(s)
                input.current?.focus()
              }}
              className="bg-fill text-ink-2 hover:bg-fill-2 hover:text-ink etiqueta rounded-full px-3.5 py-1.5 text-[12px] transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence mode="popLayout">
        {estado.tipo !== 'vacio' && (
          <motion.div
            key="resultados"
            initial={{ opacity: 0, y: -8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.985 }}
            transition={spring.snappy}
            className="relative glass rounded-panel mt-3 overflow-hidden"
          >
            {estado.tipo === 'cargando' && <ResultadosCargando />}
            {estado.tipo === 'error' && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-5"
                role="alert"
              >
                <p className="text-ink-2 text-sm">
                  No pudimos buscar: puede ser la conexión o que el servidor no responda.
                </p>
                <button
                  type="button"
                  onClick={() => setReintento((n) => n + 1)}
                  className="bg-accent text-accent-ink etiqueta rounded-full px-4 py-2 text-[12px]"
                >
                  Reintentar
                </button>
              </div>
            )}
            {estado.tipo === 'ok' && items.length === 0 && (
              <div className="px-5 py-5 text-sm" role="status">
                <p className="text-ink-2">
                  {esEan
                    ? `Ningún súper de AMBA informa el código ${q.trim()} hoy.`
                    : `No encontramos “${q.trim()}” en ningún súper de AMBA.`}
                </p>
                <p className="text-ink-3 mt-1">
                  Revisá cómo está escrito, probá con menos palabras (“leche” en vez de “leche
                  entera larga vida”) o{' '}
                  <Link href="/#categorias" className="text-accent font-medium">
                    explorá por categoría
                  </Link>
                  .
                </p>
              </div>
            )}
            {items.length > 0 && (
              <ul id={listaId} role="listbox" aria-label="Resultados" className="py-1.5">
                {items.map((p, i) => (
                  <li key={p.id} id={`${listaId}-${i}`} role="option" aria-selected={i === indice}>
                    <Resultado producto={p} activo={i === indice} onHover={() => setIndice(i)} />
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Resultado({
  producto: p,
  activo,
  onHover,
}: {
  producto: ProductoResumen
  activo: boolean
  onHover: () => void
}) {
  return (
    <div
      onMouseEnter={onHover}
      className={`mx-1.5 flex items-center gap-2 rounded-card pr-3 transition-colors ${
        activo ? 'bg-fill' : ''
      }`}
    >
      <Link
        href={`/producto/${p.id}`}
        scroll={false}
        className="flex min-w-0 flex-1 items-center gap-4 py-3 pl-3.5"
      >
        <div className="min-w-0 flex-1">
          <motion.p layoutId={`nombre-${p.id}`} className="nombre truncate">
            {nombreLegible(p.nombre, p.marca)}
          </motion.p>
          <LineaProducto
            className="mt-0.5"
            marca={p.marca}
            cantidad={p.cantidad}
            unidad={p.unidad}
          />
        </div>
        {p.precioDesde != null && (
          <div className="shrink-0 text-right">
            <p className="text-ink-3 text-[11px] font-medium tracking-wide uppercase">desde</p>
            <Price value={p.precioDesde} size="sm" />
            <p className="text-ink-3 num text-xs">
              {p.cadenas} {p.cadenas === 1 ? 'cadena' : 'cadenas'}
            </p>
          </div>
        )}
      </Link>
      <AgregarACanasta productoId={p.id} variante="compacto" />
    </div>
  )
}

function ResultadosCargando() {
  return (
    <div className="space-y-1 p-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-4 px-2 py-2.5">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
  )
}
