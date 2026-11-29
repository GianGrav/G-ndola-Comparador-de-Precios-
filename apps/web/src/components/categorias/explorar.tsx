'use client'

import {
  ArrowClockwise,
  CaretDown,
  CircleNotch,
  Funnel,
  Info,
  MagnifyingGlass,
  WifiSlash,
  X,
} from '@phosphor-icons/react'
import { motion } from 'motion/react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { AgregarACanasta } from '@/components/canasta/agregar'
import { LineaProducto } from '@/components/ui/linea-producto'
import { Price } from '@/components/ui/price'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type OrdenExplorar, type ProductoResumen, type Rubro } from '@/lib/api'
import { marcaLegible, nombreLegible, precioPorUnidad } from '@/lib/format'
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
type Coincidencia = { slug: string; nombre: string; productos: number }

export function Explorar({
  rubro,
  inicial,
}: {
  rubro: Rubro
  inicial: { sub: string | null; q?: string | null }
}) {
  const [sub, setSub] = useState<string | null>(inicial.sub)
  const [marca, setMarca] = useState<string | null>(null)
  const [orden, setOrden] = useState<OrdenExplorar>('cadenas')
  const [texto, setTexto] = useState(inicial.q ?? '')
  const [q, setQ] = useState(inicial.q && inicial.q.trim().length >= 2 ? inicial.q.trim() : '')
  const [marcas, setMarcas] = useState(rubro.marcas)
  const [items, setItems] = useState<ProductoResumen[] | null>(null)
  const [pagina, setPagina] = useState(1)
  const [hayMas, setHayMas] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState(false)
  const [errorMas, setErrorMas] = useState(false)
  const [reintento, setReintento] = useState(0)
  // En qué categorías aparece lo que se busca (null mientras se consulta).
  const [donde, setDonde] = useState<Coincidencia[] | null>(null)
  const lista = useRef<HTMLDivElement>(null)

  // La búsqueda espera a que se deje de tipear.
  useEffect(() => {
    const t = setTimeout(() => setQ(texto.trim().length >= 2 ? texto.trim() : ''), 250)
    return () => clearTimeout(t)
  }, [texto])

  // Marcas de la subcategoría elegida.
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
    setError(false)
    setErrorMas(false)
    setPagina(1)
    api
      .explorar(JSON.parse(clave), 1, ctrl.signal)
      .then((r) => {
        setItems(r.items)
        setHayMas(r.hayMas)
      })
      .catch((e: unknown) => {
        if ((e as Error).name !== 'AbortError') setError(true)
      })
    return () => ctrl.abort()
  }, [clave, reintento])

  // Con texto, averiguar en qué categorías está: para avisar si conviene buscar en otra.
  useEffect(() => {
    setDonde(null)
    if (!q) return
    const ctrl = new AbortController()
    api
      .categoriasDe(q, ctrl.signal)
      .then((r) => setDonde(r.items))
      .catch((e: unknown) => {
        if ((e as Error).name !== 'AbortError') setDonde([])
      })
    return () => ctrl.abort()
  }, [q])

  // URL compartible sin volver a pedir la página al server.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (sub) url.searchParams.set('sub', sub)
    else url.searchParams.delete('sub')
    if (q) url.searchParams.set('q', q)
    else url.searchParams.delete('q')
    window.history.replaceState(null, '', url)
  }, [sub, q])

  const elegirSub = (s: string | null) => {
    setSub(s)
    setMarca(null)
    if (lista.current && lista.current.getBoundingClientRect().top < 0) {
      lista.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const verMas = async () => {
    setCargando(true)
    setErrorMas(false)
    try {
      const r = await api.explorar(filtros, pagina + 1)
      setItems((prev) => [...(prev ?? []), ...r.items])
      setHayMas(r.hayMas)
      setPagina((p) => p + 1)
    } catch {
      setErrorMas(true)
    } finally {
      setCargando(false)
    }
  }

  const subActivo = rubro.subcategorias.find((s) => s.slug === sub)
  const hayFiltros = Boolean(sub || marca || q)
  const ambito = subActivo?.nombre ?? rubro.nombre
  // Otras categorías donde aparece, la de coincidencia más fuerte primero ("Otros" al final).
  const otras = (donde ?? [])
    .filter((c) => c.slug !== rubro.slug)
    .sort((a, b) => Number(a.slug === 'otros') - Number(b.slug === 'otros'))
  // La coincidencia más fuerte está en otra categoría: lo que se ve acá son parecidos sueltos.
  const mejorEnOtra =
    donde && donde[0] && donde[0].slug !== rubro.slug && donde[0].slug !== 'otros' ? donde[0] : null
  const limpiar = () => {
    elegirSub(null)
    setTexto('')
  }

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
              onKeyDown={(e) => e.key === 'Escape' && setTexto('')}
              placeholder={`Buscar en ${ambito.toLowerCase()}`}
              className="placeholder:text-ink-3 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
              aria-label="Buscar dentro de la categoría"
              aria-describedby="ayuda-busqueda"
              maxLength={100}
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
        <p id="ayuda-busqueda" className="text-ink-3 mt-2 min-h-4 px-4 text-xs" aria-live="polite">
          {texto.trim().length === 1 ? 'Escribí al menos 2 letras para buscar.' : ''}
        </p>
        <div className="mt-1 -mx-5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
          <Segmented label="Ordenar" options={ORDENES} value={orden} onChange={setOrden} />
        </div>

        <div className="mt-5 mb-3 flex min-h-6 items-center justify-between gap-3">
          <p className="text-ink-2 etiqueta text-[12px]">
            {subActivo?.nombre ?? `Todo ${rubro.nombre}`}
            {marca && <span className="text-ink-3"> · {marcaLegible(marca)}</span>}
            {q && <span className="text-ink-3"> · “{q}”</span>}
          </p>
          {hayFiltros && (
            <button type="button" onClick={limpiar} className="text-accent etiqueta text-[12px]">
              Limpiar filtros
            </button>
          )}
        </div>

        {/* Hay resultados acá, pero lo que mejor coincide está en otra categoría. */}
        {mejorEnOtra && items && items.length > 0 && (
          <Link
            href={`/categoria/${mejorEnOtra.slug}?q=${encodeURIComponent(q)}`}
            className="bg-fill-2 mb-3 flex items-center gap-3 rounded-card px-4 py-3 text-sm"
          >
            <Info size={18} className="text-accent shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              “{q}” coincide mejor con productos de{' '}
              <strong className="etiqueta text-[12px]">{mejorEnOtra.nombre}</strong>
            </span>
            <span className="text-accent etiqueta shrink-0 text-[12px]">Ver ahí →</span>
          </Link>
        )}

        {error ? (
          <Aviso
            icono={<WifiSlash size={30} weight="light" />}
            titulo="No pudimos cargar los productos"
            texto="Puede ser la conexión o que el servidor no responda. Probá de nuevo en un momento."
          >
            <Boton onClick={() => setReintento((n) => n + 1)} primario>
              <ArrowClockwise size={15} weight="bold" /> Reintentar
            </Boton>
          </Aviso>
        ) : items === null ? (
          <div className="space-y-2" aria-busy="true" aria-label="Cargando productos">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-[68px] w-full rounded-card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          q ? (
            <SinResultados
              q={q}
              ambito={marca ? `${ambito} de ${marcaLegible(marca)}` : ambito}
              categoria={rubro.nombre}
              acotado={Boolean(sub || marca)}
              onAmpliar={() => elegirSub(null)}
              otras={donde === null ? null : otras}
            />
          ) : (
            <Aviso
              icono={<Funnel size={30} weight="light" />}
              titulo="Nada con estos filtros"
              texto={`No hay productos con precio hoy en ${ambito.toLowerCase()}${
                marca ? ` de ${marcaLegible(marca)}` : ''
              }.`}
            >
              <Boton onClick={limpiar} primario>
                Ver todo {rubro.nombre}
              </Boton>
            </Aviso>
          )
        ) : (
          <ul className="space-y-2">
            {items.map((p, i) => (
              <Fila key={p.id} p={p} i={i} />
            ))}
          </ul>
        )}
        {errorMas && (
          <p className="text-sube mt-6 text-center text-sm" role="alert">
            No se pudieron cargar más productos.{' '}
            <button type="button" onClick={verMas} className="text-accent font-semibold underline">
              Reintentar
            </button>
          </p>
        )}
        {hayMas && items && !error && (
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

/**
 * Sin resultados para una búsqueda: dice dónde se buscó, ofrece ampliar (si había subcategoría
 * o marca) y lleva a las categorías donde sí aparece. Si no está en ningún lado, da pistas.
 */
function SinResultados({
  q,
  ambito,
  categoria,
  acotado,
  onAmpliar,
  otras,
}: {
  q: string
  ambito: string
  categoria: string
  acotado: boolean
  onAmpliar: () => void
  otras: Coincidencia[] | null
}) {
  const hayOtras = Boolean(otras && otras.length > 0)
  return (
    <Aviso
      icono={<MagnifyingGlass size={30} weight="light" />}
      titulo={`No hay “${q}” en ${ambito}`}
      texto={
        otras === null
          ? 'Buscando en otras categorías…'
          : hayOtras
            ? 'Pero lo encontramos en otras categorías:'
            : 'Tampoco aparece en otras categorías. Revisá cómo está escrito, probá con menos palabras o con el código de barras.'
      }
    >
      {acotado && (
        <Boton onClick={onAmpliar} primario={!hayOtras}>
          Buscar en todo {categoria}
        </Boton>
      )}
      {otras === null && <CircleNotch size={18} className="text-ink-3 animate-spin" />}
      {otras?.slice(0, 4).map((c, i) => (
        <Link
          key={c.slug}
          href={`/categoria/${c.slug}?q=${encodeURIComponent(q)}`}
          className={`etiqueta flex items-center gap-2 rounded-full px-4 py-2.5 text-[12px] transition-colors ${
            i === 0 && !acotado ? 'bg-accent text-accent-ink' : 'bg-fill hover:bg-fill-2 text-ink'
          }`}
        >
          {c.nombre}
          <span className="num font-normal opacity-70">{c.productos.toLocaleString('es-AR')}</span>
        </Link>
      ))}
    </Aviso>
  )
}

function Aviso({
  icono,
  titulo,
  texto,
  children,
}: {
  icono: React.ReactNode
  titulo: string
  texto: string
  children?: React.ReactNode
}) {
  return (
    <div
      className="glass rounded-panel relative flex flex-col items-center p-8 text-center"
      role="status"
    >
      <span className="text-ink-3">{icono}</span>
      <p className="font-display text-title mt-3 font-semibold text-balance">{titulo}</p>
      <p className="text-ink-2 mt-1 max-w-md text-sm">{texto}</p>
      {children && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div>
      )}
    </div>
  )
}

function Boton({
  onClick,
  primario,
  children,
}: {
  onClick: () => void
  primario?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`etiqueta flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[12px] transition-colors ${
        primario ? 'bg-accent text-accent-ink' : 'bg-fill hover:bg-fill-2'
      }`}
    >
      {children}
    </button>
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
        <LineaProducto
          className="mt-1"
          marca={p.marca}
          cantidad={p.cantidad}
          unidad={p.unidad}
          extra={`${p.cadenas} ${p.cadenas === 1 ? 'cadena' : 'cadenas'}`}
        />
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
    <nav aria-label="Subcategorías" className="mb-5 lg:mb-0">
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
