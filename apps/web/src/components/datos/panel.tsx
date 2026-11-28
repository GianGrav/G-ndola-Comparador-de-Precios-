'use client'

import { motion } from 'motion/react'
import Link from 'next/link'
import { useState } from 'react'

import { iconoCategoria } from '@/components/categorias/iconos'
import { Segmented } from '@/components/ui/segmented'
import type { IndiceRubros, Mercado, Periodo, SerieIpc } from '@/lib/api'
import { diasEntre, formatoCompacto, formatoFechaLarga, nombreCadena } from '@/lib/format'
import { spring } from '@/lib/motion'

const PERIODOS = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
] as const

const fino = new Intl.NumberFormat('es-AR', {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
})
const uno = new Intl.NumberFormat('es-AR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const mesCorto = new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' })
const mesLargo = new Intl.DateTimeFormat('es-AR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/**
 * Pestaña Datos: el mercado en números. Índice del súper, por rubro y por cadena (barras
 * divergentes: rojo sube, verde baja, como en el resto de la app) y la inflación oficial.
 */
export function PanelDatos({
  porPeriodo,
  ipc,
}: {
  porPeriodo: Record<Periodo, { rubros: IndiceRubros; mercado: Mercado } | null>
  ipc: SerieIpc[]
}) {
  const [periodo, setPeriodo] = useState<Periodo>('7')
  const datos = porPeriodo[periodo] ?? porPeriodo['7']
  if (!datos) {
    return <p className="text-ink-2">Todavía no hay datos cargados.</p>
  }
  const { rubros, mercado } = datos
  const r = mercado.resumen
  const dias = diasEntre(mercado.base, mercado.hoy)

  return (
    <div className="space-y-12">
      <p className="text-ink-2 text-sm">
        Datos de SEPA al {formatoFechaLarga(mercado.hoy)} · supermercados de AMBA
      </p>

      <section aria-label="Resumen" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Precios seguidos', formatoCompacto(r.precios)],
          ['Productos', formatoCompacto(r.productos)],
          ['Sucursales', formatoCompacto(r.sucursales)],
          ['Cadenas', String(r.cadenas)],
        ].map(([k, v]) => (
          <div key={k} className="glass rounded-card relative p-4">
            <p className="text-ink-3 meta">{k}</p>
            <p className="font-display num mt-1 text-3xl font-semibold">{v}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="indice">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="indice" className="font-display text-title font-semibold">
              Índice del súper
            </h2>
            <p className="text-ink-3 mt-0.5 text-xs">
              Variación típica de {formatoCompacto(rubros.super.productos)} productos en {dias} días
            </p>
          </div>
          <Segmented label="Período" options={PERIODOS} value={periodo} onChange={setPeriodo} />
        </div>
        <div className="glass rounded-panel relative p-6">
          <p
            className={`font-display num text-hero font-bold ${
              (rubros.super.variacion ?? 0) > 0
                ? 'text-sube'
                : (rubros.super.variacion ?? 0) < 0
                  ? 'text-baja'
                  : ''
            }`}
          >
            {rubros.super.variacion == null ? '—' : fino.format(rubros.super.variacion)}
          </p>
          <p className="text-ink-2 num mt-2 text-sm">
            Hoy cambiaron {r.subasHoy.toLocaleString('es-AR')} precios hacia arriba y{' '}
            {r.bajasHoy.toLocaleString('es-AR')} hacia abajo.
          </p>
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Barras
          titulo="Por categoría"
          nota="variación típica de sus productos"
          filas={rubros.rubros.map((x) => ({
            clave: x.slug,
            nombre: x.nombre,
            valor: x.variacion ?? 0,
            detalle: `${x.productos.toLocaleString('es-AR')} productos`,
            href: `/categoria/${x.slug}`,
            icono: x.slug,
          }))}
        />
        <Barras
          titulo="Por cadena"
          nota="variación típica de sus productos"
          filas={mercado.cadenas.map((c) => ({
            clave: String(c.cadena.id),
            nombre: nombreCadena(c.cadena),
            valor: c.variacion,
            detalle: `${c.productos.toLocaleString('es-AR')} productos`,
          }))}
        />
      </div>

      <Ipc series={ipc} />

      <section className="text-ink-3 max-w-prose space-y-2 text-xs leading-relaxed">
        <h2 className="text-ink-2 meta">Cómo se calcula</h2>
        <p>
          Para cada producto se compara la mediana de su precio en cada cadena, hoy y al inicio del
          período; la variación del producto es la mediana entre comercios. Entran productos que
          venden 3 o más comercios. Los índices son promedios geométricos con cada variación
          acotada, y se descartan saltos de más de +150 % o −60 % como errores de carga.
        </p>
        <p>Precios de SEPA (Secretaría de Comercio, datos.gob.ar). IPC del INDEC, región GBA.</p>
      </section>
    </div>
  )
}

function Barras({
  titulo,
  nota,
  filas,
}: {
  titulo: string
  nota: string
  filas: {
    clave: string
    nombre: string
    valor: number
    detalle: string
    href?: string
    icono?: string
  }[]
}) {
  const max = Math.max(0.0005, ...filas.map((f) => Math.abs(f.valor)))
  const ordenadas = [...filas].sort((a, b) => b.valor - a.valor)
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-title font-semibold">{titulo}</h2>
        <p className="text-ink-3 text-xs">{nota}</p>
      </div>
      <ul className="glass rounded-panel relative space-y-1 p-3">
        {ordenadas.map((f) => {
          const sube = f.valor > 0
          const Icono = f.icono ? iconoCategoria(f.icono) : null
          const contenido = (
            <>
              <span className="flex min-w-0 items-center gap-2">
                {Icono && <Icono size={16} weight="light" className="text-ink-3 shrink-0" />}
                <span className="etiqueta truncate text-[12px]">{f.nombre}</span>
              </span>
              <span className="bg-fill relative h-2 rounded-full" aria-hidden>
                <span className="bg-ink-3 absolute top-[-3px] bottom-[-3px] left-1/2 w-px" />
                <motion.span
                  className={`absolute inset-y-0 rounded-full ${sube ? 'bg-sube left-1/2' : 'bg-baja right-1/2'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${(Math.abs(f.valor) / max) * 50}%` }}
                  transition={spring.smooth}
                />
              </span>
              <span
                className={`num text-right text-xs font-medium ${
                  sube ? 'text-sube' : f.valor < 0 ? 'text-baja' : 'text-ink-2'
                }`}
              >
                {fino.format(f.valor)}
              </span>
            </>
          )
          const clase =
            'grid grid-cols-[minmax(7rem,11rem)_1fr_4.5rem] items-center gap-3 rounded-control px-2 py-2'
          return (
            <li key={f.clave} title={`${f.nombre}: ${fino.format(f.valor)} · ${f.detalle}`}>
              {f.href ? (
                <Link href={f.href} className={`${clase} hover:bg-fill transition-colors`}>
                  {contenido}
                </Link>
              ) : (
                <div className={clase}>{contenido}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Inflación mensual del INDEC: una fila de barras por serie (mismo eje en las dos). */
function Ipc({ series }: { series: SerieIpc[] }) {
  const [hover, setHover] = useState<{ serie: string; i: number } | null>(null)
  const recortes = series.map((s) => ({ ...s, meses: s.meses.slice(-12) }))
  const valores = recortes.flatMap((s) => s.meses.map((m) => m.variacionMensual ?? 0))
  if (valores.length === 0) return null
  const max = Math.max(0.001, ...valores)
  const W = 600
  const H = 120
  return (
    <section aria-labelledby="ipc">
      <h2 id="ipc" className="font-display text-title font-semibold">
        Inflación oficial
      </h2>
      <p className="text-ink-3 mt-0.5 mb-4 text-xs">
        IPC del INDEC, GBA. Variación mensual de los últimos 12 meses.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {recortes.map((s) => {
          const n = s.meses.length
          const paso = W / n
          const ancho = Math.max(4, paso - 6)
          const ultimo = s.meses.at(-1)
          const activo = hover?.serie === s.clave ? s.meses[hover.i] : undefined
          const mostrado = activo ?? ultimo
          return (
            <div key={s.clave} className="glass rounded-panel relative p-5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="etiqueta text-[12px]">
                  {s.clave === 'alimentos' ? 'Alimentos y bebidas' : 'Nivel general'}
                </p>
                {ultimo?.variacionInteranual != null && (
                  <p className="text-ink-3 num text-xs">
                    interanual {uno.format(ultimo.variacionInteranual)}
                  </p>
                )}
              </div>
              {mostrado && (
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="font-display num text-3xl font-semibold">
                    {mostrado.variacionMensual == null
                      ? '—'
                      : uno.format(mostrado.variacionMensual)}
                  </span>
                  <span className="text-ink-3 text-xs">
                    {mesLargo.format(new Date(mostrado.mes))}
                  </span>
                </p>
              )}
              <svg
                viewBox={`0 0 ${W} ${H + 18}`}
                className="mt-3 block w-full"
                role="img"
                aria-label={`IPC ${s.nombre}: variación mensual`}
                onMouseLeave={() => setHover(null)}
              >
                <line x1={0} x2={W} y1={H} y2={H} stroke="var(--hairline)" />
                {s.meses.map((m, i) => {
                  const v = m.variacionMensual ?? 0
                  const h = Math.max(2, (v / max) * (H - 8))
                  const x = i * paso + (paso - ancho) / 2
                  const esHover = hover?.serie === s.clave && hover.i === i
                  return (
                    <g key={m.mes}>
                      <path
                        d={`M${x},${H} V${H - h + 4} Q${x},${H - h} ${x + 4},${H - h} H${x + ancho - 4} Q${x + ancho},${H - h} ${x + ancho},${H - h + 4} V${H} Z`}
                        className={
                          esHover || (!hover && i === n - 1)
                            ? 'fill-[var(--accent)]'
                            : 'fill-[var(--ink-3)]'
                        }
                      />
                      {(i === 0 || i === n - 1 || i % 3 === 0) && (
                        <text
                          x={x + ancho / 2}
                          y={H + 14}
                          textAnchor="middle"
                          className="fill-[var(--ink-3)] text-[11px]"
                        >
                          {mesCorto.format(new Date(m.mes)).replace('.', '')}
                        </text>
                      )}
                      {/* Área de hover más grande que la barra. */}
                      <rect
                        x={i * paso}
                        y={0}
                        width={paso}
                        height={H}
                        fill="transparent"
                        onMouseEnter={() => setHover({ serie: s.clave, i })}
                      >
                        <title>{`${mesLargo.format(new Date(m.mes))}: ${
                          m.variacionMensual == null ? 'sin dato' : uno.format(m.variacionMensual)
                        }`}</title>
                      </rect>
                    </g>
                  )
                })}
              </svg>
            </div>
          )
        })}
      </div>
    </section>
  )
}
