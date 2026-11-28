'use client'

import { CaretDown, TrendDown, TrendUp } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { Delta, Price } from '@/components/ui/price'
import { Segmented } from '@/components/ui/segmented'
import { iconoCategoria } from '@/components/categorias/iconos'
import {
  api,
  type Categoria,
  type FiltroCategoria,
  type Mercado,
  type Movimiento,
  type Periodo,
} from '@/lib/api'
import {
  diasEntre,
  formatoFechaCorta,
  formatoPresentacion,
  marcaLegible,
  nombreCadena,
  nombreLegible,
} from '@/lib/format'
import { spring } from '@/lib/motion'

// Las cadenas se mueven poco en pocos días: dos decimales para que se distingan.
const porcentajeFino = new Intl.NumberFormat('es-AR', {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
})

const PERIODOS = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
] as const
/** Qué subió, qué bajó y cuánto se movió cada cadena. Arranca con datos del server. */
export function Panorama({ inicial, categorias }: { inicial: Mercado; categorias: Categoria[] }) {
  const [periodo, setPeriodo] = useState<Periodo>(inicial.periodo)
  const [tipo, setTipo] = useState<FiltroCategoria>('super')
  const [datos, setDatos] = useState(inicial)
  const [cargando, setCargando] = useState(false)
  const primera = useRef(true)

  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    const ctrl = new AbortController()
    setCargando(true)
    api
      .mercado(periodo, tipo, ctrl.signal)
      .then(setDatos)
      .catch(() => {})
      .finally(() => setCargando(false))
    return () => ctrl.abort()
  }, [periodo, tipo])

  const dias = diasEntre(datos.base, datos.hoy)
  const desde =
    dias < Number(periodo)
      ? `desde el ${formatoFechaCorta(datos.base)} (${dias} días con datos)`
      : `en ${dias} días`

  return (
    <section aria-labelledby="movimientos" className="mt-16">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="movimientos" className="font-display text-title font-semibold tracking-[-0.02em]">
            Lo que se movió
          </h2>
          <p className="text-ink-2 num mt-0.5 text-sm">Variación de precios {desde}</p>
        </div>
        <Segmented label="Período" options={PERIODOS} value={periodo} onChange={setPeriodo} />
      </div>

      <FiltroRubros categorias={categorias} valor={tipo} onChange={setTipo} />

      {/* Ojo: nada de opacity en este contenedor. Un ancestro con opacidad < 1 (o animada) se
          vuelve la raíz del backdrop en Chrome y el vidrio de adentro deja de pintar su
          contenido. El atenuado de carga va dentro de cada panel. */}
      <div className="grid gap-4 md:grid-cols-2">
        <Lista
          titulo="Más subieron"
          icono={<TrendUp size={18} weight="bold" className="text-sube" />}
          items={datos.subieron}
          vacio="Ningún producto subió en este período."
          cargando={cargando}
        />
        <Lista
          titulo="Más bajaron"
          icono={<TrendDown size={18} weight="bold" className="text-baja" />}
          items={datos.bajaron}
          vacio="Ningún producto bajó en este período."
          cargando={cargando}
        />
      </div>

      <Cadenas datos={datos} />
      <ComoSeCalcula />
    </section>
  )
}

function Lista({
  titulo,
  icono,
  items,
  vacio,
  cargando,
}: {
  titulo: string
  icono: React.ReactNode
  items: Movimiento[]
  vacio: string
  cargando: boolean
}) {
  return (
    <div className="glass rounded-panel relative p-2">
      <h3 className="flex items-center gap-2 px-3 pt-2 pb-1 text-sm font-semibold">
        {icono}
        {titulo}
      </h3>
      {items.length === 0 ? (
        <p className="text-ink-3 px-3 py-6 text-sm">{vacio}</p>
      ) : (
        <ol className={`transition-opacity duration-200 ${cargando ? 'opacity-50' : ''}`}>
          <AnimatePresence initial={false} mode="popLayout">
            {items.map((p, i) => (
              <motion.li
                key={p.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ ...spring.smooth, delay: i * 0.02 }}
              >
                <Link
                  href={`/producto/${p.id}`}
                  scroll={false}
                  className="hover:bg-fill flex items-center gap-3 rounded-card px-3 py-2.5 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <motion.p
                      layoutId={`nombre-${p.id}`}
                      className="truncate text-[15px] font-medium tracking-[-0.01em]"
                    >
                      {nombreLegible(p.nombre, p.marca)}
                    </motion.p>
                    <p className="text-ink-3 truncate text-xs">
                      {[marcaLegible(p.marca), formatoPresentacion(p.cantidad, p.unidad)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                    <Delta value={p.variacion} variant="pill" />
                    <span className="text-ink-2">
                      <Price
                        value={p.precioDesde}
                        size="sm"
                        className="!text-[13px] !font-medium"
                      />
                    </span>
                  </div>
                </Link>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
    </div>
  )
}

/** Barras divergentes desde cero: a la derecha suben, a la izquierda bajan. */
function Cadenas({ datos }: { datos: Mercado }) {
  const max = Math.max(0.001, ...datos.cadenas.map((c) => Math.abs(c.variacion)))
  if (datos.cadenas.length === 0) return null
  return (
    <div className="glass rounded-panel relative mt-4 p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">Por cadena</h3>
        <p className="text-ink-3 text-xs">variación típica de sus productos</p>
      </div>
      <ul className="space-y-2.5">
        {datos.cadenas.map(({ cadena, variacion, productos }) => {
          const ancho = `${(Math.abs(variacion) / max) * 50}%`
          const sube = variacion > 0
          return (
            <li
              key={cadena.id}
              className="grid grid-cols-[minmax(7rem,9rem)_1fr_4.5rem] items-center gap-3 text-sm"
            >
              <span className="truncate" title={`${productos.toLocaleString('es-AR')} productos`}>
                {nombreCadena(cadena)}
              </span>
              <span className="bg-fill relative h-2 rounded-full" aria-hidden>
                <span className="bg-ink-3 absolute top-[-3px] bottom-[-3px] left-1/2 w-px" />
                <motion.span
                  className={`absolute inset-y-0 rounded-full ${sube ? 'bg-sube left-1/2' : 'bg-baja right-1/2'}`}
                  initial={{ width: 0 }}
                  animate={{ width: ancho }}
                  transition={spring.smooth}
                />
              </span>
              <span
                className={`num text-right text-xs font-medium ${
                  sube ? 'text-sube' : variacion < 0 ? 'text-baja' : 'text-ink-2'
                }`}
              >
                {porcentajeFino.format(variacion)}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ComoSeCalcula() {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="mt-4 px-1">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="text-ink-2 hover:text-ink flex items-center gap-1.5 text-sm font-medium"
      >
        Cómo se calcula
        <motion.span animate={{ rotate: abierto ? 180 : 0 }} transition={spring.snappy}>
          <CaretDown size={14} weight="bold" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={spring.smooth}
            className="overflow-hidden"
          >
            <ul className="text-ink-2 mt-3 max-w-prose list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
              <li>
                Para cada producto se toma la mediana del precio en cada cadena, hoy y en la fecha
                base. La variación del producto es la mediana entre comercios.
              </li>
              <li>
                Solo entran productos que venden al menos 3 comercios distintos (las banderas de un
                mismo comercio, como Carrefour Hiper, Market y Express, cuentan una vez).
              </li>
              <li>
                Variaciones mayores a +150 % o menores a −60 % se descartan como probables errores
                de carga.
              </li>
              <li>
                “Súper” deja productos que se venden por peso o volumen: alimentos, bebidas,
                limpieza. SEPA no informa categorías.
              </li>
              <li>
                La variación de una cadena es un promedio geométrico de sus productos, con cada
                variación acotada entre −50 % y +100 %.
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Filtro de rubro para los movimientos: "Todo el súper" o un rubro puntual. */
function FiltroRubros({
  categorias,
  valor,
  onChange,
}: {
  categorias: Categoria[]
  valor: FiltroCategoria
  onChange: (v: FiltroCategoria) => void
}) {
  const opciones = [
    { slug: 'super', nombre: 'Todo el súper' },
    ...categorias.filter((c) => c.super && c.productos > 0),
  ]
  return (
    <div
      role="radiogroup"
      aria-label="Rubro"
      className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]"
    >
      {opciones.map((c) => {
        const activo = c.slug === valor
        const Icono = iconoCategoria(c.slug)
        return (
          <button
            key={c.slug}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onChange(c.slug)}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${
              activo ? 'text-accent-ink' : 'text-ink-2 hover:text-ink bg-fill'
            }`}
          >
            {activo && (
              <motion.span
                layoutId="rubro-activo"
                transition={spring.snappy}
                className="bg-accent absolute inset-0 rounded-full"
              />
            )}
            <Icono size={15} weight={activo ? 'bold' : 'light'} className="relative" aria-hidden />
            <span className="relative">{c.nombre}</span>
          </button>
        )
      })}
    </div>
  )
}
