'use client'

import { Basket, PencilSimple, Trash } from '@phosphor-icons/react'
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

import { Search } from '@/components/search'
import { PriceChart } from '@/components/ui/price-chart'
import { Delta, Price } from '@/components/ui/price'
import { Skeleton } from '@/components/ui/skeleton'
import { canastaApi, type Canasta, type EvolucionCanasta, type ItemCanasta } from '@/lib/api'
import {
  formatoFechaCorta,
  formatoPorcentaje,
  formatoPrecio,
  formatoPresentacion,
  marcaLegible,
  nombreCadena,
  nombreLegible,
} from '@/lib/format'
import { spring } from '@/lib/motion'

import { AgregarACanasta } from './agregar'
import { useCanasta } from './contexto'

const meses = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' })

export function MiCanasta() {
  const { canasta, error } = useCanasta()
  const [evolucion, setEvolucion] = useState<EvolucionCanasta | null>(null)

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

  if (canasta === null) return <Cargando />
  if (!canasta || canasta.items.length === 0) return <Vacia />

  return (
    <div className="space-y-10">
      <Encabezado canasta={canasta} evolucion={evolucion} />
      {error && <p className="text-sube text-sm">{error}</p>}
      <VsInflacion evolucion={evolucion} />
      <PorCadena canasta={canasta} />
      <Productos items={canasta.items} />
      <section>
        <h2 className="font-display mb-3 text-lg font-semibold tracking-[-0.02em]">
          Sumar productos
        </h2>
        <Search />
      </section>
    </div>
  )
}

function Encabezado({
  canasta,
  evolucion,
}: {
  canasta: Canasta
  evolucion: EvolucionCanasta | null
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

  return (
    <section className="glass rounded-panel relative p-6 sm:p-8">
      <div className="flex items-center gap-2">
        {editando ? (
          <input
            autoFocus
            value={nombre}
            maxLength={60}
            onChange={(e) => setNombre(e.target.value)}
            onBlur={guardar}
            onKeyDown={(e) => e.key === 'Enter' && guardar()}
            className="bg-fill rounded-control px-2 py-1 text-sm font-medium outline-none"
            aria-label="Nombre de la canasta"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="text-ink-2 hover:text-ink flex items-center gap-1.5 text-sm font-medium"
          >
            {canasta.nombre}
            <PencilSimple size={13} />
          </button>
        )}
        <span className="text-ink-3 num text-sm">
          · {canasta.items.length} {canasta.items.length === 1 ? 'producto' : 'productos'}
        </span>
      </div>
      <p className="text-ink-2 mt-4 text-sm">Tu canasta hoy</p>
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
            {canasta.sinPrecio} sin precio hoy (no suman al total)
          </span>
        )}
      </div>
      <p className="text-ink-3 mt-1 text-xs">
        Precio típico en AMBA: la mediana entre cadenas de lo que cobra cada una.
      </p>
      {puntos.length > 1 && (
        <div className="mt-5">
          <PriceChart puntos={puntos} alto={120} />
        </div>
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
    { nombre: 'IPC alimentos GBA', valor: alimentos?.equivalente ?? null, destacada: false },
    { nombre: 'IPC general GBA', valor: general?.equivalente ?? null, destacada: false },
  ]
  const max = Math.max(0.0005, ...filas.map((f) => Math.abs(f.valor ?? 0)))
  const mesIpc = alimentos ? meses.format(new Date(alimentos.mes)) : null
  const dif =
    evolucion.variacion != null && alimentos?.equivalente != null
      ? evolucion.variacion - alimentos.equivalente
      : null

  return (
    <section aria-labelledby="inflacion">
      <h2 id="inflacion" className="font-display text-lg font-semibold tracking-[-0.02em]">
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
          los alimentos según el INDEC.
        </p>
      )}
      <ul className="mt-4 space-y-3">
        {filas.map((f) => (
          <li
            key={f.nombre}
            className="grid grid-cols-[9rem_1fr_4.5rem] items-center gap-3 text-sm"
          >
            <span className={f.destacada ? 'font-semibold' : 'text-ink-2'}>{f.nombre}</span>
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

function PorCadena({ canasta }: { canasta: Canasta }) {
  const completas = canasta.porCadena.filter((c) => c.faltantes === 0)
  const masBarata = completas[0]
  return (
    <section aria-labelledby="donde">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="donde" className="font-display text-lg font-semibold tracking-[-0.02em]">
          Dónde te conviene
        </h2>
        <p className="text-ink-3 text-xs">sucursal típica de cada cadena</p>
      </div>
      {masBarata && completas.length > 1 && (
        <p className="text-ink-2 mb-3 text-sm">
          Comprando todo en <strong className="text-ink">{nombreCadena(masBarata.cadena)}</strong>{' '}
          ahorrás{' '}
          <strong className="text-baja num">
            {formatoPrecio(completas.at(-1)!.total - masBarata.total)}
          </strong>{' '}
          frente a la más cara que tiene todo.
        </p>
      )}
      <ol className="glass rounded-panel relative divide-hairline divide-y px-4">
        {canasta.porCadena.map((c, i) => (
          <li key={c.cadena.id} className="flex items-center gap-3 py-3">
            <span className="text-ink-3 num w-5 text-sm">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{nombreCadena(c.cadena)}</p>
              {c.faltantes > 0 ? (
                <p className="text-ink-3 text-xs">
                  no tiene {c.faltantes} de {canasta.items.length}
                </p>
              ) : (
                masBarata &&
                c !== masBarata && (
                  <p className="text-ink-3 num text-xs">
                    +{formatoPrecio(c.total - masBarata.total)}
                  </p>
                )
              )}
            </div>
            <span className={c.faltantes > 0 ? 'text-ink-3' : ''}>
              <Price value={c.total} size="sm" />
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Productos({ items }: { items: ItemCanasta[] }) {
  return (
    <section aria-labelledby="productos">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="productos" className="font-display text-lg font-semibold tracking-[-0.02em]">
          Productos
        </h2>
        <p className="text-ink-3 text-xs sm:hidden">deslizá para quitar</p>
      </div>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <Fila key={item.productoId} item={item} />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}

/** Fila con swipe a la izquierda para quitar (como en iOS) y stepper de cantidad. */
function Fila({ item }: { item: ItemCanasta }) {
  const { quitar } = useCanasta()
  const controles = useAnimationControls()
  // El fondo rojo aparece a medida que se arrastra: la fila es de vidrio y se transparentaría.
  const x = useMotionValue(0)
  const opacidadBorrar = useTransform(x, [-120, -16, 0], [1, 0.4, 0])
  // Un arrastre no es un toque: si se movió, el click que llega al soltar no abre la ficha.
  const arrastro = useRef(false)
  const alSoltar = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -140 || info.velocity.x < -800) {
      void controles.start({ x: '-110%', transition: spring.snappy })
      // Sin esperar la animación: el quitado optimista dispara la salida de la fila.
      void quitar(item.productoId)
    } else {
      void controles.start({ x: 0, transition: spring.snappy })
    }
  }
  const subtotal = item.precioTipico != null ? item.precioTipico * item.cantidad : null

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginTop: 0 }}
      transition={spring.smooth}
      className="relative overflow-hidden rounded-card"
    >
      <motion.div
        aria-hidden
        style={{ opacity: opacidadBorrar }}
        className="bg-sube absolute inset-0 flex items-center justify-end pr-6 text-white"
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
        className="glass relative flex items-center gap-3 rounded-card px-4 py-3"
      >
        <Link
          href={`/producto/${item.productoId}`}
          scroll={false}
          draggable={false}
          onClick={(e) => arrastro.current && e.preventDefault()}
          className="min-w-0 flex-1 select-none"
        >
          <p className="truncate font-medium tracking-[-0.01em]">
            {nombreLegible(item.nombre, item.marca)}
          </p>
          <p className="text-ink-3 truncate text-xs">
            {[marcaLegible(item.marca), formatoPresentacion(item.presentacion, item.unidad)]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </Link>
        <div className="text-right">
          {subtotal != null ? (
            <Price value={subtotal} size="sm" />
          ) : (
            <span className="text-ink-3 text-xs">sin precio hoy</span>
          )}
          {item.cantidad > 1 && item.precioTipico != null && (
            <p className="text-ink-3 num text-[11px]">
              {item.cantidad} × {formatoPrecio(item.precioTipico)}
            </p>
          )}
        </div>
        <AgregarACanasta productoId={item.productoId} variante="compacto" />
      </motion.div>
    </motion.li>
  )
}

function Vacia() {
  return (
    <div className="space-y-8">
      <div className="glass rounded-panel relative flex flex-col items-start gap-3 p-8">
        <span className="bg-fill grid size-12 place-items-center rounded-2xl">
          <Basket size={26} weight="light" />
        </span>
        <h2 className="font-display text-title font-semibold">Armá tu canasta</h2>
        <p className="text-ink-2 max-w-prose text-sm leading-relaxed">
          Sumá lo que comprás seguido y vas a ver cuánto te cuesta hoy, en qué cadena te conviene y
          si tu canasta sube más o menos que la inflación oficial. Se guarda en este navegador.
        </p>
      </div>
      <Search />
    </div>
  )
}

function Cargando() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-56 w-full rounded-panel" />
      <Skeleton className="h-32 w-full rounded-panel" />
    </div>
  )
}
