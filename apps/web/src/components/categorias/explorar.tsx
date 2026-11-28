'use client'

import { CaretDown, CircleNotch, MagnifyingGlass, X } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { AgregarACanasta } from '@/components/canasta/agregar'
import { Price } from '@/components/ui/price'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type OrdenExplorar, type ProductoResumen, type Rubro } from '@/lib/api'
import { formatoPresentacion, marcaLegible, nombreLegible, precioPorUnidad } from '@/lib/format'
import { spring } from '@/lib/motion'

const ORDENES = [
  { value: 'cadenas', label: 'Más comunes' },
  { value: 'precio', label: 'Más baratos' },
  { value: 'unidad', label: 'Por kilo / litro' },
] as const

/**
 * Explorar un rubro sin saber el nombre exacto: subrubros (columna en desktop, píldoras en
 * mobile), marca, orden y una búsqueda que se queda dentro del rubro. Los filtros viajan en la
 * URL para poder compartir o volver.
 */
export function Explorar({ rubro, inicial }: { rubro: Rubro; inicial: { sub: string | null } }) {
  const [sub, setSub] = useState<string | null>(inicial.sub)
  const [marca, setMarca] = useState<string | null>(null)
  const [orden, setOrden] = useState<OrdenExplorar>('cadenas')
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [marcas, setMarcas] = useState(rubro.marcas)
  const [items, setItems] = useState<ProductoResumen[] | null>(null)
  const [pagina, setPagina] = useState(1)
  const [hayMas, setHayMas] = useState(false)
  const [cargando, setCargando] = useState(false)
  const lista = useRef<HTMLDivElement>(null)

  // La búsqueda espera a que se deje de tipear.
  useEffect(() => {
    const t = setTimeout(() => setQ(texto.trim().length >= 2 ? texto.trim() : ''), 250)
    return () => clearTimeout(t)
  }, [texto])

  // Marcas del subrubro elegido.
  useEffect(() => {
    if (!sub) {
      setMarcas(rubro.marcas)
      return
    }
    const ctrl = new AbortController()
    api
      .rubro(rubro.slug, sub, ctrl.signal)
      .then((r) => setMarcas(r.marcas))
      .catch(() => {})
    return () => ctrl.abort()
  }, [rubro.slug, rubro.marcas, sub])

  const filtros = { categoria: rubro.slug, subcategoria: sub, marca, q, orden }
  const clave = JSON.stringify(filtros)

  useEffect(() => {
    const ctrl = new AbortController()
    setItems(null)
    setPagina(1)
    api
      .explorar(JSON.parse(clave), 1, ctrl.signal)
      .then((r) => {
        setItems(r.items)
        setHayMas(r.hayMas)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [clave])

  // URL compartible sin volver a pedir la página al server.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (sub) url.searchParams.set('sub', sub)
    else url.searchParams.delete('sub')
    window.history.replaceState(null, '', url)
  }, [sub])

  const elegirSub = (s: string | null) => {
    setSub(s)
    setMarca(null)
    if (lista.current && lista.current.getBoundingClientRect().top < 0) {
      lista.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const verMas = async () => {
    setCargando(true)
    try {
      const r = await api.explorar(filtros, pagina + 1)
      setItems((prev) => [...(prev ?? []), ...r.items])
      setHayMas(r.hayMas)
      setPagina((p) => p + 1)
    } finally {
      setCargando(false)
    }
  }

  const subActivo = rubro.subcategorias.find((s) => s.slug === sub)
  const hayFiltros = Boolean(sub || marca || q)

  return (
    <div className="lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-10">
      <Subrubros rubro={rubro} valor={sub} onChange={elegirSub} />

      <div ref={lista} className="min-w-0 scroll-mt-6">
        {/* Barra de filtros */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="glass relative flex min-w-0 flex-1 items-center gap-2 rounded-full py-2.5 pr-2 pl-4">
            <MagnifyingGlass size={17} className="text-ink-3 shrink-0" aria-hidden />
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={`Buscar en ${(subActivo?.nombre ?? rubro.nombre).toLowerCase()}`}
              className="placeholder:text-ink-3 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
              aria-label="Buscar dentro del rubro"
            />
            {texto && (
              <button
                type="button"
                onClick={() => setTexto('')}
                className="text-ink-3 hover:text-ink grid size-7 place-items-center rounded-full"
                aria-label="Borrar búsqueda"
              >
                <X size={14} weight="bold" />
              </button>
            )}
          </label>
          <SelectorMarca marcas={marcas} valor={marca} onChange={setMarca} />
        </div>
        <div className="mt-3 -mx-5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
          <Segmented label="Ordenar" options={ORDENES} value={orden} onChange={setOrden} />
        </div>

        <div className="mt-5 mb-3 flex min-h-6 items-center justify-between gap-3">
          <p className="text-ink-2 etiqueta text-[12px]">
            {subActivo?.nombre ?? `Todo ${rubro.nombre}`}
            {marca && <span className="text-ink-3"> · {marcaLegible(marca)}</span>}
          </p>
          {hayFiltros && (
            <button
              type="button"
              onClick={() => {
                elegirSub(null)
                setTexto('')
              }}
              className="text-accent etiqueta text-[12px]"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {items === null ? (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-[68px] w-full rounded-card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="glass rounded-panel relative p-8 text-center">
            <p className="font-display text-title font-semibold">Sin resultados</p>
            <p className="text-ink-2 mt-1 text-sm">
              {q
                ? `No encontramos “${q}” acá.`
                : 'No hay productos con precio hoy con estos filtros.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {items.map((p, i) => (
              <Fila key={p.id} p={p} i={i} />
            ))}
          </ul>
        )}
        {hayMas && items && (
          <button
            type="button"
            onClick={verMas}
            disabled={cargando}
            className="bg-fill hover:bg-fill-2 etiqueta mx-auto mt-6 flex items-center gap-2 rounded-full px-6 py-3 text-[13px] transition-colors"
          >
            {cargando && <CircleNotch size={16} className="animate-spin" />}
            Ver más
          </button>
        )}
      </div>
    </div>
  )
}

function Fila({ p, i }: { p: ProductoResumen; i: number }) {
  const porUnidad =
    p.precioDesde != null ? precioPorUnidad(p.precioDesde, p.cantidad, p.unidad) : null
  return (
    <motion.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.smooth, delay: Math.min(i % 20, 10) * 0.015 }}
      className="glass relative flex items-center gap-3 rounded-card py-2 pr-3 pl-4"
    >
      <Link href={`/producto/${p.id}`} scroll={false} className="min-w-0 flex-1 py-1.5">
        <motion.p layoutId={`nombre-${p.id}`} className="nombre line-clamp-2 text-[15px]">
          {nombreLegible(p.nombre, p.marca)}
        </motion.p>
        <p className="text-ink-3 meta mt-1 truncate">
          {[
            marcaLegible(p.marca),
            formatoPresentacion(p.cantidad, p.unidad),
            `${p.cadenas} ${p.cadenas === 1 ? 'cadena' : 'cadenas'}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </Link>
      {p.precioDesde != null && (
        <div className="shrink-0 text-right">
          <p className="text-ink-3 meta">desde</p>
          <Price value={p.precioDesde} size="sm" />
          {porUnidad && <p className="text-ink-3 num text-[11px]">{porUnidad}</p>}
        </div>
      )}
      <AgregarACanasta productoId={p.id} variante="compacto" />
    </motion.li>
  )
}

/** Subrubros: lista fija a la izquierda en desktop, píldoras deslizables en mobile. */
function Subrubros({
  rubro,
  valor,
  onChange,
}: {
  rubro: Rubro
  valor: string | null
  onChange: (s: string | null) => void
}) {
  const opciones = [
    { slug: null, nombre: `Todo ${rubro.nombre}`, productos: rubro.productos },
    ...rubro.subcategorias.filter((s) => s.productos > 0),
  ]
  if (opciones.length <= 2) return null
  return (
    <nav aria-label="Subrubros" className="mb-5 lg:mb-0">
      <ul className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0">
        {opciones.map((s) => {
          const activo = s.slug === valor
          return (
            <li key={s.slug ?? 'todo'} className="shrink-0">
              <button
                type="button"
                onClick={() => onChange(s.slug)}
                aria-pressed={activo}
                className={`etiqueta relative flex w-full items-center justify-between gap-3 rounded-full px-3.5 py-2 text-left text-[12px] transition-colors lg:rounded-control lg:py-2.5 ${
                  activo
                    ? 'text-accent-ink'
                    : 'text-ink-2 hover:text-ink bg-fill lg:bg-transparent lg:hover:bg-fill'
                }`}
              >
                {activo && (
                  <motion.span
                    layoutId="subrubro-activo"
                    transition={spring.snappy}
                    className="bg-accent absolute inset-0 rounded-[inherit]"
                  />
                )}
                <span className="relative">{s.nombre}</span>
                <span
                  className={`num relative text-[11px] font-normal ${activo ? 'opacity-80' : 'text-ink-3'}`}
                >
                  {s.productos.toLocaleString('es-AR')}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** Marca: un select nativo (en mobile abre el selector del sistema) con estilo de píldora. */
function SelectorMarca({
  marcas,
  valor,
  onChange,
}: {
  marcas: Rubro['marcas']
  valor: string | null
  onChange: (m: string | null) => void
}) {
  if (marcas.length === 0) return null
  return (
    <label className="glass relative flex shrink-0 items-center rounded-full sm:w-56">
      <span className="sr-only">Marca</span>
      <select
        value={valor ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="etiqueta w-full cursor-pointer appearance-none bg-transparent py-3 pr-10 pl-4 text-[12px] outline-none"
      >
        <option value="">Todas las marcas</option>
        {marcas.map((m) => (
          <option key={m.marca} value={m.marca}>
            {marcaLegible(m.marca)} ({m.productos})
          </option>
        ))}
      </select>
      <CaretDown
        size={14}
        weight="bold"
        className="text-ink-3 pointer-events-none absolute right-4"
      />
    </label>
  )
}
