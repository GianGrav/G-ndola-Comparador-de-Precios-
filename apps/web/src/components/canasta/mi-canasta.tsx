'use client'

import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  MapPin,
  Basket,
  CaretDown,
  Check,
  Copy,
  PencilSimple,
  ShareNetwork,
  Storefront,
  Trash,
} from '@phosphor-icons/react'
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'motion/react'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import { iconoCategoria } from '@/components/categorias/iconos'
import { Search } from '@/components/search'
import { PriceChart } from '@/components/ui/price-chart'
import { LineaProducto } from '@/components/ui/linea-producto'
import { Delta, Price } from '@/components/ui/price'
import { Skeleton } from '@/components/ui/skeleton'
import {
  canastaApi,
  type Cadena,
  type Canasta,
  type Alternativa,
  type Categoria,
  type EvolucionCanasta,
  type ItemCanasta,
} from '@/lib/api'
import {
  masBarato,
  mejorPar,
  porRubro,
  precioEn,
  totalesPorCadena,
  type Combinacion,
  type TotalCadena,
} from '@/lib/canasta'
import {
  formatoFechaCorta,
  formatoPorcentaje,
  formatoPrecio,
  formatoPresentacion,
  nombreCadena,
  nombreLegible,
} from '@/lib/format'
import { spring } from '@/lib/motion'

import { AgregarACanasta } from './agregar'
import { useCanasta } from './contexto'

const meses = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' })

/**
 * La canasta, ordenada en tres bloques:
 * - Resumen: cuánto sale hoy (precio típico o en la cadena elegida), evolución y acciones.
 * - Productos agrupados por rubro, con el precio de la cadena elegida.
 * - Dónde conviene (una cadena o combinando dos) y tu inflación vs. la oficial.
 * En desktop los productos van a la izquierda y el resto en una columna a la derecha.
 */
export function MiCanasta({ categorias }: { categorias: Categoria[] }) {
  const { canasta, error } = useCanasta()
  const [evolucion, setEvolucion] = useState<EvolucionCanasta | null>(null)
  // null = precio típico de AMBA; un id = ver todo con los precios de esa cadena.
  const [cadenaId, setCadenaId] = useState<number | null>(null)

  // Recalcular la evolución cuando cambian los productos o las cantidades.
  const firma = canasta ? canasta.items.map((i) => `${i.productoId}:${i.cantidad}`).join(',') : ''
  useEffect(() => {
    if (!canasta?.id || canasta.items.length === 0) {
      setEvolucion(null)
      return
    }
    let vigente = true
    canastaApi
      .evolucion(canasta.id, 30)
      .then((e) => vigente && setEvolucion(e))
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [canasta?.id, firma]) // canasta completa no: cambia en cada respuesta de la API

  // "Cambiá por este y ahorrás": la mejor alternativa por kilo de cada producto.
  const [alternativas, setAlternativas] = useState<Map<number, Alternativa>>(new Map())
  useEffect(() => {
    if (!canasta?.id || canasta.items.length === 0) return
    let vigente = true
    canastaApi
      .alternativas(canasta.id)
      .then(
        (r) =>
          vigente && setAlternativas(new Map(r.items.map((i) => [i.productoId, i.alternativa]))),
      )
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [canasta?.id, firma])

  const items = canasta?.items
  const totales = useMemo(() => (items ? totalesPorCadena(items) : []), [items])
  const par = useMemo(() => (items ? mejorPar(items) : null), [items])
  const cadenas = useMemo(
    () => new Map((canasta?.porCadena ?? []).map((c) => [c.cadena.id, c.cadena])),
    [canasta?.porCadena],
  )

  if (canasta === null) return <Cargando />
  if (!canasta || canasta.items.length === 0) return <Vacia />

  const elegida = cadenaId != null ? totales.find((t) => t.cadenaId === cadenaId) : undefined
  const nombres = new Map(categorias.map((c) => [c.slug, c.nombre]))

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-x-10 lg:gap-y-8">
      <div className="lg:col-start-2 lg:row-start-1">
        <Resumen
          canasta={canasta}
          evolucion={evolucion}
          elegida={elegida}
          cadena={cadenaId != null ? cadenas.get(cadenaId) : undefined}
          onTipico={() => setCadenaId(null)}
          totales={totales}
          cadenas={cadenas}
        />
        {error && <p className="text-sube mt-3 text-sm">{error}</p>}
      </div>

      <div className="min-w-0 space-y-10 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <Productos
          alternativas={alternativas}
          cadenaId={cadenaId}
          cadenas={cadenas}
          totales={totales}
          onCadena={setCadenaId}
          grupos={porRubro(
            canasta.items,
            categorias.map((c) => c.slug),
          )}
          nombres={nombres}
        />
        <section aria-labelledby="sumar">
          <h2 id="sumar" className="font-display text-title mb-3 font-semibold">
            Sumar productos
          </h2>
          <Search />
          <p className="text-ink-3 mt-3 text-sm">
            O explorá por categoría desde el{' '}
            <Link href="/#categorias" className="text-accent font-medium">
              inicio
            </Link>
            .
          </p>
        </section>
      </div>

      <div className="space-y-10 lg:col-start-2 lg:row-start-2">
        <DondeConviene
          totales={totales}
          par={par}
          cadenas={cadenas}
          seleccionada={cadenaId}
          onElegir={(id) => setCadenaId((actual) => (actual === id ? null : id))}
        />
        <VsInflacion evolucion={evolucion} />
      </div>
    </div>
  )
}

// ---------- Resumen ----------

function Resumen({
  canasta,
  evolucion,
  elegida,
  cadena,
  onTipico,
  totales,
  cadenas,
}: {
  canasta: Canasta
  evolucion: EvolucionCanasta | null
  elegida: TotalCadena | undefined
  cadena: Cadena | undefined
  onTipico: () => void
  totales: TotalCadena[]
  cadenas: Map<number, Cadena>
}) {
  const { renombrar } = useCanasta()
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState(canasta.nombre)
  const puntos = useMemo(
    () => evolucion?.puntos.map((p) => ({ fecha: p.fecha, valor: p.total })) ?? [],
    [evolucion],
  )
  const guardar = () => {
    setEditando(false)
    const limpio = nombre.trim()
    if (limpio && limpio !== canasta.nombre) void renombrar(limpio)
    else setNombre(canasta.nombre)
  }
  const unidades = canasta.items.reduce((acc, i) => acc + i.cantidad, 0)
  const mejor = totales.find((t) => t.faltan.length === 0)

  return (
    <section className="glass rounded-panel relative p-6 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        {editando ? (
          <input
            autoFocus
            value={nombre}
            maxLength={60}
            onChange={(e) => setNombre(e.target.value)}
            onBlur={guardar}
            onKeyDown={(e) => e.key === 'Enter' && guardar()}
            className="bg-fill rounded-control etiqueta min-w-0 flex-1 px-2 py-1 text-[13px] outline-none"
            aria-label="Nombre de la canasta"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="text-ink-2 hover:text-ink etiqueta flex min-w-0 items-center gap-1.5 text-[13px]"
          >
            <span className="truncate">{canasta.nombre}</span>
            <PencilSimple size={13} className="shrink-0" />
          </button>
        )}
        <Acciones canasta={canasta} mejor={mejor} cadenas={cadenas} />
      </div>
      <p className="text-ink-3 meta num mt-1">
        {canasta.items.length} {canasta.items.length === 1 ? 'producto' : 'productos'} · {unidades}{' '}
        {unidades === 1 ? 'unidad' : 'unidades'}
      </p>

      <div className="mt-6">
        {elegida && cadena ? (
          <>
            <p className="text-ink-2 text-sm">
              Comprando todo en <strong className="text-ink">{nombreCadena(cadena)}</strong>
            </p>
            <Price value={elegida.total} size="hero" />
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {elegida.faltan.length > 0 && (
                <span className="text-sube">
                  No tiene {elegida.faltan.length} de {canasta.items.length}
                </span>
              )}
              <button type="button" onClick={onTipico} className="text-accent font-medium">
                Ver precio típico
              </button>
            </p>
          </>
        ) : (
          <>
            <p className="text-ink-2 text-sm">Tu canasta hoy</p>
            <Price value={canasta.total} size="hero" />
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              {evolucion ? (
                <Delta
                  value={evolucion.variacion}
                  variant="pill"
                  decimales={2}
                  label={`desde el ${formatoFechaCorta(evolucion.desde)}`}
                />
              ) : (
                <Skeleton className="h-6 w-40" />
              )}
              {canasta.sinPrecio > 0 && (
                <span className="text-ink-3 text-xs">
                  {canasta.sinPrecio} sin precio hoy (no suman)
                </span>
              )}
            </div>
            <p className="text-ink-3 mt-2 text-xs leading-relaxed">
              Precio típico en AMBA: la mediana entre cadenas de lo que cobra cada una.
            </p>
          </>
        )}
      </div>

      {puntos.length > 1 && !elegida && (
        <div className="mt-5">
          <PriceChart puntos={puntos} alto={110} />
        </div>
      )}

      {mejor && !elegida && (
        <div className="bg-baja-fill rounded-card mt-5 flex items-center gap-3 px-4 py-3">
          <Storefront size={22} weight="duotone" className="text-baja shrink-0" />
          <p className="text-sm leading-snug">
            Lo más barato con todo: <strong>{nombreCadena(cadenas.get(mejor.cadenaId)!)}</strong>,{' '}
            <strong className="num">{formatoPrecio(mejor.total)}</strong>
          </p>
        </div>
      )}
    </section>
  )
}

/** Compartir o copiar la lista (para el súper o para mandar por WhatsApp) y vaciar. */
function Acciones({
  canasta,
  mejor,
  cadenas,
}: {
  canasta: Canasta
  mejor: TotalCadena | undefined
  cadenas: Map<number, Cadena>
}) {
  const { vaciar } = useCanasta()
  const [copiada, setCopiada] = useState(false)
  const [confirmar, setConfirmar] = useState(false)

  useEffect(() => {
    if (!confirmar) return
    const t = setTimeout(() => setConfirmar(false), 4000)
    return () => clearTimeout(t)
  }, [confirmar])

  const texto = () => {
    const lineas = canasta.items.map((i) => {
      const precio =
        i.precioTipico != null ? ` — ${formatoPrecio(i.precioTipico * i.cantidad)}` : ''
      return `• ${i.cantidad} × ${nombreLegible(i.nombre, i.marca)}${precio}`
    })
    const pie = [`Total típico: ${formatoPrecio(canasta.total)}`]
    if (mejor) {
      pie.push(
        `Más barata: ${nombreCadena(cadenas.get(mejor.cadenaId)!)} ${formatoPrecio(mejor.total)}`,
      )
    }
    return [canasta.nombre, '', ...lineas, '', ...pie].join('\n')
  }

  const compartir = async () => {
    const t = texto()
    if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: canasta.nombre, text: t })
        return
      } catch {
        // Cancelado: probamos copiar.
      }
    }
    await navigator.clipboard.writeText(t)
    setCopiada(true)
    setTimeout(() => setCopiada(false), 2000)
  }

  const boton =
    'bg-fill hover:bg-fill-2 etiqueta flex h-9 items-center gap-1.5 rounded-full px-3 text-[11px] transition-colors'
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button type="button" onClick={compartir} className={boton} aria-label="Compartir lista">
        {copiada ? (
          <>
            <Check size={15} weight="bold" className="text-baja" /> Copiada
          </>
        ) : (
          <>
            <ShareNetwork size={15} weight="bold" className="pointer-coarse:inline hidden" />
            <Copy size={15} weight="bold" className="pointer-coarse:hidden" />
            <span className="hidden sm:inline">Lista</span>
          </>
        )}
      </button>
      <button
        type="button"
        onClick={() => (confirmar ? (setConfirmar(false), void vaciar()) : setConfirmar(true))}
        className={`${boton} ${confirmar ? '!bg-sube text-white' : ''}`}
        aria-label={confirmar ? 'Confirmar: vaciar canasta' : 'Vaciar canasta'}
      >
        <Trash size={15} weight="bold" />
        {confirmar && <span>¿Vaciar?</span>}
      </button>
    </div>
  )
}

// ---------- Productos ----------

function Productos({
  grupos,
  nombres,
  cadenaId,
  cadenas,
  totales,
  onCadena,
  alternativas,
}: {
  alternativas: Map<number, Alternativa>
  grupos: [string, ItemCanasta[]][]
  nombres: Map<string, string>
  cadenaId: number | null
  cadenas: Map<number, Cadena>
  totales: TotalCadena[]
  onCadena: (id: number | null) => void
}) {
  const { poner } = useCanasta()
  const [quitado, setQuitado] = useState<ItemCanasta | null>(null)

  useEffect(() => {
    if (!quitado) return
    const t = setTimeout(() => setQuitado(null), 5000)
    return () => clearTimeout(t)
  }, [quitado])

  const subtotal = (lista: ItemCanasta[]) =>
    lista.reduce((acc, i) => {
      const p = cadenaId != null ? precioEn(i, cadenaId) : i.precioTipico
      return acc + (p ?? 0) * i.cantidad
    }, 0)

  return (
    <section aria-labelledby="productos">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="productos" className="font-display text-title font-semibold">
            Productos
          </h2>
          <p className="text-ink-3 mt-0.5 text-xs">
            <span className="pointer-coarse:inline hidden">
              Deslizá a la izquierda para quitar ·{' '}
            </span>
            Tocá uno para ver su historial
          </p>
        </div>
        <SelectorCadena
          valor={cadenaId}
          onChange={onCadena}
          opciones={totales.map((t) => ({ id: t.cadenaId, cadena: cadenas.get(t.cadenaId) }))}
        />
      </div>

      <div className="space-y-7">
        {grupos.map(([slug, lista]) => {
          const Icono = iconoCategoria(slug)
          return (
            <div key={slug}>
              <div className="mb-2 flex items-center justify-between gap-3 px-1">
                <h3 className="text-ink-2 etiqueta flex items-center gap-2 text-[12px]">
                  <Icono size={16} weight="light" aria-hidden />
                  {nombres.get(slug) ?? 'Otros'}
                  <span className="text-ink-3 num font-normal">{lista.length}</span>
                </h3>
                <span className="text-ink-3 num text-xs">{formatoPrecio(subtotal(lista))}</span>
              </div>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {lista.map((item) => (
                    <Fila
                      key={item.productoId}
                      item={item}
                      cadenaId={cadenaId}
                      cadenas={cadenas}
                      alternativa={alternativas.get(item.productoId)}
                      onQuitado={setQuitado}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          )
        })}
      </div>

      <AnimatePresence>
        {quitado && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={spring.snappy}
            role="status"
            className="glass glass-thick fixed inset-x-4 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.5rem)] z-50 mx-auto flex max-w-md items-center gap-3 rounded-full py-2 pr-2 pl-5 sm:bottom-6"
          >
            <p className="min-w-0 flex-1 truncate text-sm">
              Quitaste{' '}
              <strong className="nombre">{nombreLegible(quitado.nombre, quitado.marca)}</strong>
            </p>
            <button
              type="button"
              onClick={() => {
                void poner(quitado.productoId, quitado.cantidad)
                setQuitado(null)
              }}
              className="bg-accent text-accent-ink etiqueta flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px]"
            >
              <ArrowCounterClockwise size={14} weight="bold" /> Deshacer
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function SelectorCadena({
  valor,
  onChange,
  opciones,
}: {
  valor: number | null
  onChange: (id: number | null) => void
  opciones: { id: number; cadena: Cadena | undefined }[]
}) {
  return (
    <label className="glass relative flex items-center rounded-full">
      <span className="sr-only">Ver precios de</span>
      <Storefront size={16} className="text-ink-3 pointer-events-none absolute left-3.5" />
      <select
        value={valor ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        className="etiqueta cursor-pointer appearance-none bg-transparent py-2.5 pr-9 pl-9 text-[11px] outline-none"
      >
        <option value="">Precio típico</option>
        {opciones.map(
          (o) =>
            o.cadena && (
              <option key={o.id} value={o.id}>
                {nombreCadena(o.cadena)}
              </option>
            ),
        )}
      </select>
      <CaretDown
        size={13}
        weight="bold"
        className="text-ink-3 pointer-events-none absolute right-3.5"
      />
    </label>
  )
}

/** Fila con swipe a la izquierda para quitar (como en iOS) y stepper de cantidad. */
function Fila({
  item,
  cadenaId,
  cadenas,
  alternativa,
  onQuitado,
}: {
  item: ItemCanasta
  cadenaId: number | null
  cadenas: Map<number, Cadena>
  alternativa: Alternativa | undefined
  onQuitado: (i: ItemCanasta) => void
}) {
  const { quitar, reemplazar } = useCanasta()
  const controles = useAnimationControls()
  // El fondo rojo aparece a medida que se arrastra: la fila es de vidrio y se transparentaría.
  const x = useMotionValue(0)
  const opacidadBorrar = useTransform(x, [-120, -16, 0], [1, 0.4, 0])
  // Un arrastre no es un toque: si se movió, el click que llega al soltar no abre la ficha.
  const arrastro = useRef(false)
  const alSoltar = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -140 || info.velocity.x < -800) {
      void controles.start({ x: '-110%', transition: spring.snappy })
      onQuitado(item)
      // Sin esperar la animación: el quitado optimista dispara la salida de la fila.
      void quitar(item.productoId)
    } else {
      void controles.start({ x: 0, transition: spring.snappy })
    }
  }

  const unitario = cadenaId != null ? precioEn(item, cadenaId) : item.precioTipico
  const barato = masBarato(item)
  // Pista de ahorro: si en otra cadena está bastante más barato que lo que se está mirando.
  const pista =
    barato && unitario != null && barato.cadenaId !== cadenaId && unitario - barato.precio > 1
      ? barato
      : null

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginTop: 0 }}
      transition={spring.smooth}
      // Sin overflow-hidden: en Chrome un ancestro que recorta deja sin pintar el contenido del
      // vidrio después de una animación de layout. El fondo rojo se redondea solo.
      className="rounded-card"
    >
      <div className="relative">
        <motion.div
          aria-hidden
          style={{ opacity: opacidadBorrar }}
          className="bg-sube absolute inset-0 flex items-center justify-end rounded-card pr-6 text-white"
        >
          <Trash size={20} weight="bold" />
        </motion.div>
        <motion.div
          style={{ x }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={{ left: 0.9, right: 0.05 }}
          onPointerDown={() => (arrastro.current = false)}
          onDragStart={() => (arrastro.current = true)}
          onDragEnd={alSoltar}
          animate={controles}
          className="glass relative flex items-center gap-3 rounded-card py-3 pr-3 pl-4"
        >
          <Link
            href={`/producto/${item.productoId}`}
            scroll={false}
            draggable={false}
            onClick={(e) => arrastro.current && e.preventDefault()}
            className="min-w-0 flex-1 select-none"
          >
            <p className="nombre line-clamp-2 text-[15px]">
              {nombreLegible(item.nombre, item.marca)}
            </p>
            <LineaProducto
              className="mt-1"
              marca={item.marca}
              cantidad={item.presentacion}
              unidad={item.unidad}
            />
            {pista && (
              <p className="text-baja mt-1 truncate text-xs">
                {formatoPrecio(pista.precio)} en {nombreCadena(cadenas.get(pista.cadenaId)!)}
              </p>
            )}
          </Link>
          <div className="shrink-0 text-right">
            {unitario != null ? (
              <>
                <Price value={unitario * item.cantidad} size="sm" />
                {item.cantidad > 1 && (
                  <p className="text-ink-3 num text-[11px]">
                    {item.cantidad} × {formatoPrecio(unitario)}
                  </p>
                )}
              </>
            ) : (
              <span className="text-ink-3 meta">
                {cadenaId != null ? 'no lo tiene' : 'sin precio hoy'}
              </span>
            )}
          </div>
          <AgregarACanasta productoId={item.productoId} variante="compacto" />
        </motion.div>
      </div>
      {alternativa && alternativa.ahorro >= 0.1 && (
        <div className="text-ink-2 mx-3 flex items-center gap-2 rounded-b-card border-x border-b border-hairline px-3 py-2 text-xs">
          <ArrowsLeftRight size={14} className="text-baja shrink-0" aria-hidden />
          <Link href={`/producto/${alternativa.id}`} className="min-w-0 flex-1 truncate">
            <span className="text-baja font-semibold">
              {Math.round(alternativa.ahorro * 100)}% menos por kilo:
            </span>{' '}
            <span className="nombre">{nombreLegible(alternativa.nombre, alternativa.marca)}</span>{' '}
            <span className="text-ink-3 num">
              {formatoPresentacion(alternativa.cantidad, alternativa.unidad)} ·{' '}
              {formatoPrecio(alternativa.precioTipico)}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => void reemplazar(item.productoId, alternativa.id, item.cantidad)}
            className="text-accent etiqueta shrink-0 text-[11px]"
          >
            Cambiar
          </button>
        </div>
      )}
    </motion.li>
  )
}

// ---------- Dónde conviene ----------

function DondeConviene({
  totales,
  par,
  cadenas,
  seleccionada,
  onElegir,
}: {
  totales: TotalCadena[]
  par: Combinacion | null
  cadenas: Map<number, Cadena>
  seleccionada: number | null
  onElegir: (id: number) => void
}) {
  const [todas, setTodas] = useState(false)
  const completas = totales.filter((t) => t.faltan.length === 0)
  const mejor = completas[0]
  const ahorroPar = par && mejor ? mejor.total - par.total : null
  const visibles = todas ? totales : totales.slice(0, 5)

  return (
    <section aria-labelledby="donde">
      <h2 id="donde" className="font-display text-title font-semibold">
        Dónde te conviene
      </h2>
      <p className="text-ink-3 mt-0.5 mb-4 text-xs">
        Sucursal típica de cada cadena. Tocá una para ver tu canasta con sus precios.
      </p>

      <Link
        href="/cerca"
        className="glass rounded-panel relative mb-4 flex items-center gap-3 p-4 transition-transform active:scale-[0.99]"
      >
        <span className="bg-accent text-accent-ink grid size-10 shrink-0 place-items-center rounded-full">
          <MapPin size={20} weight="fill" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="nombre block text-[15px]">Cerca tuyo</span>
          <span className="text-ink-3 block text-xs">
            Cuánto sale en cada súper a pocas cuadras, con sus precios reales.
          </span>
        </span>
        <span className="text-accent etiqueta text-[12px]">Ver →</span>
      </Link>

      {par && ahorroPar != null && ahorroPar > 1 && (
        <div className="glass rounded-panel relative mb-4 p-5">
          <p className="text-ink-3 meta">Combinando dos cadenas</p>
          <div className="mt-1 flex items-baseline justify-between gap-3">
            <Price value={par.total} size="md" />
            <span className="bg-baja-fill text-baja num rounded-full px-2.5 py-1 text-xs font-semibold">
              −{formatoPrecio(ahorroPar)}
            </span>
          </div>
          <ul className="mt-3 space-y-2">
            {par.cadenas.map((c) => (
              <li key={c.cadenaId} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="nombre">{nombreCadena(cadenas.get(c.cadenaId)!)}</span>
                  <span className="text-ink-3 num ml-1.5 text-xs">
                    {c.items.length} {c.items.length === 1 ? 'producto' : 'productos'}
                  </span>
                </span>
                <span className="num">{formatoPrecio(c.total)}</span>
              </li>
            ))}
          </ul>
          <p className="text-ink-3 mt-3 text-xs">
            Frente a comprar todo en {nombreCadena(cadenas.get(mejor!.cadenaId)!)}.
          </p>
        </div>
      )}

      <ol className="glass rounded-panel relative divide-hairline divide-y overflow-hidden">
        {visibles.map((t, i) => {
          const cadena = cadenas.get(t.cadenaId)
          if (!cadena) return null
          const activa = t.cadenaId === seleccionada
          return (
            <li key={t.cadenaId}>
              <button
                type="button"
                onClick={() => onElegir(t.cadenaId)}
                aria-pressed={activa}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                  activa ? 'bg-fill-2' : 'hover:bg-fill'
                }`}
              >
                <span className="text-ink-3 num w-5 text-sm">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="nombre truncate text-[15px]">{nombreCadena(cadena)}</p>
                  {t.faltan.length > 0 ? (
                    <p className="text-ink-3 text-xs">no tiene {t.faltan.length}</p>
                  ) : (
                    mejor &&
                    t !== mejor && (
                      <p className="text-ink-3 num text-xs">
                        +{formatoPrecio(t.total - mejor.total)}
                      </p>
                    )
                  )}
                </div>
                {t === mejor && (
                  <span className="bg-baja-fill text-baja meta rounded-full px-2 py-0.5">
                    más barata
                  </span>
                )}
                <span className={t.faltan.length > 0 ? 'text-ink-3' : ''}>
                  <Price value={t.total} size="sm" />
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {totales.length > 5 && (
        <button
          type="button"
          onClick={() => setTodas((v) => !v)}
          className="text-accent etiqueta mt-3 px-1 text-[12px]"
        >
          {todas ? 'Ver menos' : `Ver las ${totales.length} cadenas`}
        </button>
      )}
    </section>
  )
}

/** Tu inflación vs la oficial, con el método a la vista. */
function VsInflacion({ evolucion }: { evolucion: EvolucionCanasta | null }) {
  if (!evolucion) return null
  const alimentos = evolucion.ipc.find((s) => s.clave === 'alimentos')
  const general = evolucion.ipc.find((s) => s.clave === 'general')
  const filas = [
    { nombre: 'Tu canasta', valor: evolucion.variacion, destacada: true },
    { nombre: 'IPC alimentos', valor: alimentos?.equivalente ?? null, destacada: false },
    { nombre: 'IPC general', valor: general?.equivalente ?? null, destacada: false },
  ]
  const max = Math.max(0.0005, ...filas.map((f) => Math.abs(f.valor ?? 0)))
  const mesIpc = alimentos ? meses.format(new Date(alimentos.mes)) : null
  const dif =
    evolucion.variacion != null && alimentos?.equivalente != null
      ? evolucion.variacion - alimentos.equivalente
      : null

  return (
    <section aria-labelledby="inflacion">
      <h2 id="inflacion" className="font-display text-title font-semibold">
        Tu inflación vs. la oficial
      </h2>
      {dif != null && (
        <p className="text-ink-2 mt-1 text-sm">
          En {evolucion.dias} días tu canasta{' '}
          {Math.abs(dif) < 0.0005 ? (
            'se movió igual que'
          ) : (
            <>
              subió{' '}
              <strong className={dif > 0 ? 'text-sube' : 'text-baja'}>
                {dif > 0 ? 'más' : 'menos'}
              </strong>{' '}
              que
            </>
          )}{' '}
          los alimentos según el INDEC (GBA).
        </p>
      )}
      <ul className="mt-4 space-y-3">
        {filas.map((f) => (
          <li
            key={f.nombre}
            className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-3 text-sm"
          >
            <span className={`etiqueta text-[12px] ${f.destacada ? '' : 'text-ink-2'}`}>
              {f.nombre}
            </span>
            <span className="bg-fill relative h-2.5 rounded-full">
              <motion.span
                className={`absolute inset-y-0 left-0 rounded-full ${
                  f.destacada ? 'bg-accent' : 'bg-ink-3'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${(Math.abs(f.valor ?? 0) / max) * 100}%` }}
                transition={spring.smooth}
              />
            </span>
            <span className="num text-right font-medium">
              {f.valor == null ? '—' : formatoPorcentaje(f.valor, 2)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-ink-3 mt-3 max-w-prose text-xs leading-relaxed">
        Todavía hay {evolucion.dias} días de precios. Para comparar, la variación mensual del IPC
        {mesIpc ? ` de ${mesIpc}` : ''} (
        {alimentos?.variacionMensual != null
          ? `alimentos ${formatoPorcentaje(alimentos.variacionMensual)}`
          : 'sin dato'}
        ) se lleva a esa misma cantidad de días. Con un mes completo de datos se compara mes contra
        mes.
      </p>
    </section>
  )
}

// ---------- Estados ----------

function Vacia() {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="glass rounded-panel relative flex flex-col items-start gap-3 p-8">
        <span className="bg-fill grid size-12 place-items-center rounded-2xl">
          <Basket size={26} weight="light" />
        </span>
        <h2 className="font-display text-title font-semibold">Armá tu canasta</h2>
        <p className="text-ink-2 max-w-prose text-sm leading-relaxed">
          Sumá lo que comprás seguido y vas a ver cuánto te cuesta hoy, en qué cadena te conviene (o
          qué dos cadenas combinar) y si tu canasta sube más o menos que la inflación oficial. Se
          guarda en este navegador.
        </p>
        <Link
          href="/#categorias"
          className="bg-accent text-accent-ink etiqueta mt-2 rounded-full px-4 py-2.5 text-[12px]"
        >
          Explorar por categoría
        </Link>
      </div>
      <Search />
    </div>
  )
}

function Cargando() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-card" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-panel lg:col-start-2 lg:row-start-1" />
    </div>
  )
}
