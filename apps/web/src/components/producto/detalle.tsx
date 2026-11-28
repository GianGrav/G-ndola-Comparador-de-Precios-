'use client'

import { Tag } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { AgregarACanasta } from '@/components/canasta/agregar'
import { PriceChart, type Punto } from '@/components/ui/price-chart'
import { Delta, Price } from '@/components/ui/price'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type Historial, type Producto } from '@/lib/api'
import {
  formatoFechaLarga,
  formatoPrecio,
  formatoPresentacion,
  marcaLegible,
  nombreCadena,
  nombreLegible,
  precioPorUnidad,
} from '@/lib/format'
import { spring } from '@/lib/motion'

const RANGOS = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
  { value: '365', label: '1A' },
] as const
type Rango = (typeof RANGOS)[number]['value']

function restarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

/**
 * La serie del gráfico: el precio más bajo del día, en una cadena o entre todas.
 *
 * Entre todas, solo cuentan las cadenas con datos en todo el período: si no, una cadena que
 * empieza a informar el producto a mitad de camino hace "bajar" el mínimo sin que nadie haya
 * bajado un precio (pasaba con la leche: −32% que era solo La Anónima apareciendo).
 */
function serie(h: Historial | null, cadena: string | null): Punto[] {
  if (!h) return []
  const fechas = h.series.flatMap((s) => s.puntos.map((p) => p.fecha)).sort()
  const [primera, ultima] = [fechas[0], fechas.at(-1)]
  const completa = (s: Historial['series'][number]) =>
    s.puntos[0]?.fecha === primera && s.puntos.at(-1)?.fecha === ultima
  const estables = h.series.filter(completa)
  const usar = cadena
    ? h.series.filter((s) => s.cadena.slug === cadena)
    : estables.length > 0
      ? estables
      : h.series
  const porFecha = new Map<string, number>()
  for (const s of usar) {
    for (const p of s.puntos) {
      const actual = porFecha.get(p.fecha)
      if (actual === undefined || p.min < actual) porFecha.set(p.fecha, p.min)
    }
  }
  return [...porFecha.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, valor]) => ({ fecha, valor }))
}

export function ProductoDetalle({ producto }: { producto: Producto }) {
  const [rango, setRango] = useState<Rango>('30')
  const [cadena, setCadena] = useState<string | null>(null)
  const [historial, setHistorial] = useState<Historial | null>(null)
  const [scrub, setScrub] = useState<Punto | null>(null)

  useEffect(() => {
    if (!producto.fechaDatos) return
    const ctrl = new AbortController()
    api
      .historial(producto.id, restarDias(producto.fechaDatos, Number(rango)), ctrl.signal)
      .then(setHistorial)
      .catch(() => {})
    return () => ctrl.abort()
  }, [producto.id, producto.fechaDatos, rango])

  const puntos = useMemo(() => serie(historial, cadena), [historial, cadena])
  const masBarato = producto.precios[0]
  const cadenaActiva = cadena ? producto.precios.find((p) => p.cadena.slug === cadena) : undefined
  const precioActual = cadenaActiva ? cadenaActiva.min : masBarato?.min
  const valor = scrub?.valor ?? precioActual ?? null
  const variacionRango =
    puntos.length > 1 ? (scrub ?? puntos.at(-1)!).valor / puntos[0]!.valor - 1 : null
  const presentacion = formatoPresentacion(producto.cantidad, producto.unidad)
  const porUnidad =
    valor != null ? precioPorUnidad(valor, producto.cantidad, producto.unidad) : null

  return (
    <article className="px-5 pt-2 pb-10 sm:px-8">
      <header className="pr-10">
        <p className="text-ink-2 text-sm font-medium">
          {[marcaLegible(producto.marca), presentacion].filter(Boolean).join(' · ')}
        </p>
        <motion.h1
          layoutId={`nombre-${producto.id}`}
          className="font-display text-title mt-1 font-semibold text-balance"
        >
          {nombreLegible(producto.nombre, producto.marca)}
        </motion.h1>
        <p className="text-ink-3 mt-1 font-mono text-xs font-light tracking-wider">
          EAN {producto.ean}
        </p>
        <div className="mt-4">
          <AgregarACanasta productoId={producto.id} />
        </div>
      </header>

      {/* Cifra protagonista: cambia al hacer scrub sobre el gráfico */}
      <section className="mt-6">
        <p className="text-ink-2 num h-5 text-sm">
          {scrub
            ? formatoFechaLarga(scrub.fecha)
            : cadenaActiva
              ? `Precio más bajo en ${nombreCadena(cadenaActiva.cadena)}`
              : masBarato
                ? `Más barato hoy, en ${nombreCadena(masBarato.cadena)}`
                : 'Sin precios vigentes'}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {valor != null ? <Price value={valor} size="lg" /> : <Skeleton className="h-12 w-40" />}
          <Delta
            value={variacionRango}
            label={scrub ? undefined : `en ${RANGOS.find((r) => r.value === rango)?.label}`}
          />
        </div>
        {porUnidad && <p className="text-ink-3 num mt-1 text-sm">{porUnidad}</p>}
      </section>

      <section className="mt-5">
        {historial ? (
          puntos.length > 1 ? (
            <PriceChart puntos={puntos} onScrub={setScrub} alto={190} />
          ) : (
            <p className="text-ink-3 grid h-[190px] place-items-center text-sm">
              Todavía no hay historia suficiente para este rango.
            </p>
          )
        ) : (
          <Skeleton className="h-[190px] w-full rounded-card" />
        )}
        <div className="mt-3 flex items-center justify-between gap-3">
          <Segmented label="Rango" options={RANGOS} value={rango} onChange={setRango} />
          <VariacionesCompactas v={producto.variacion} />
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-semibold tracking-[-0.02em]">Por cadena</h2>
          <p className="text-ink-3 text-xs">precio más bajo · rango entre sucursales</p>
        </div>
        <ol className="divide-hairline divide-y">
          {producto.precios.map((p, i) => {
            const activa = cadena === p.cadena.slug
            const promo = p.minConPromo < p.min
            return (
              <li key={p.cadena.id}>
                <button
                  type="button"
                  onClick={() => setCadena(activa ? null : p.cadena.slug)}
                  aria-pressed={activa}
                  className={`-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3 rounded-card px-3 py-3 text-left transition-colors ${
                    activa ? 'bg-fill' : 'hover:bg-fill'
                  }`}
                >
                  <Monograma nombre={nombreCadena(p.cadena)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {nombreCadena(p.cadena)}
                      {i === 0 && (
                        <span className="bg-baja-fill text-baja ml-2 rounded-chip px-1.5 py-0.5 align-[2px] text-[11px] font-semibold">
                          Más barato
                        </span>
                      )}
                    </p>
                    <p className="text-ink-3 num text-xs">
                      {p.sucursales} {p.sucursales === 1 ? 'sucursal' : 'sucursales'}
                      {p.max > p.min && ` · hasta ${formatoPrecio(p.max)}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <Price value={p.min} size="sm" />
                    {promo && (
                      <p className="text-accent num flex items-center justify-end gap-1 text-xs font-medium">
                        <Tag size={12} weight="fill" /> {formatoPrecio(p.minConPromo)} con promo
                      </p>
                    )}
                  </div>
                </button>
              </li>
            )
          })}
        </ol>
        {producto.precios.length === 0 && (
          <p className="text-ink-2 text-sm">Ninguna sucursal de AMBA informa este producto hoy.</p>
        )}
      </section>
    </article>
  )
}

function VariacionesCompactas({ v }: { v: Producto['variacion'] }) {
  return (
    <dl className="text-ink-3 hidden gap-3 text-xs sm:flex">
      {(
        [
          ['7D', v.d7],
          ['30D', v.d30],
          ['90D', v.d90],
        ] as const
      ).map(([k, val]) => (
        <div key={k} className="flex items-center gap-1">
          <dt>{k}</dt>
          <dd>
            <Delta value={val} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Sin logos todavía: inicial sobre un disco neutro (el color queda reservado para datos). */
function Monograma({ nombre }: { nombre: string }) {
  return (
    <motion.span
      layout
      transition={spring.snappy}
      className="bg-fill-2 font-display grid size-9 shrink-0 place-items-center rounded-[0.7rem] text-sm font-semibold"
      aria-hidden
    >
      {nombre
        .replace(/^(super|hiper)?mercados?\s+/i, '')
        .charAt(0)
        .toUpperCase()}
    </motion.span>
  )
}
