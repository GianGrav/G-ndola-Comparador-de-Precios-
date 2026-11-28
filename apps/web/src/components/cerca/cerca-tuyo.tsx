'use client'

import {
  Basket,
  CaretDown,
  CircleNotch,
  Crosshair,
  MapPin,
  NavigationArrow,
} from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'

import { useCanasta } from '@/components/canasta/contexto'
import { Price } from '@/components/ui/price'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { canastaApi, type SucursalCercana } from '@/lib/api'
import { formatoPrecio, nombreCadena, nombreLegible } from '@/lib/format'
import { spring } from '@/lib/motion'

/** Puntos de referencia para quien no quiere compartir su ubicación. */
const ZONAS = [
  { nombre: 'Microcentro', lat: -34.6037, lng: -58.3816 },
  { nombre: 'Palermo', lat: -34.5889, lng: -58.43 },
  { nombre: 'Belgrano', lat: -34.5627, lng: -58.4565 },
  { nombre: 'Caballito', lat: -34.6186, lng: -58.441 },
  { nombre: 'Flores', lat: -34.628, lng: -58.463 },
  { nombre: 'Villa Urquiza', lat: -34.573, lng: -58.487 },
  { nombre: 'Vicente López', lat: -34.526, lng: -58.473 },
  { nombre: 'San Isidro', lat: -34.4708, lng: -58.5286 },
  { nombre: 'Tigre', lat: -34.426, lng: -58.5797 },
  { nombre: 'Pilar', lat: -34.4587, lng: -58.9142 },
  { nombre: 'Morón', lat: -34.6534, lng: -58.6198 },
  { nombre: 'Ramos Mejía', lat: -34.6411, lng: -58.564 },
  { nombre: 'San Justo', lat: -34.682, lng: -58.56 },
  { nombre: 'Avellaneda', lat: -34.6626, lng: -58.365 },
  { nombre: 'Lanús', lat: -34.7, lng: -58.392 },
  { nombre: 'Lomas de Zamora', lat: -34.7605, lng: -58.4062 },
  { nombre: 'Quilmes', lat: -34.7206, lng: -58.2546 },
  { nombre: 'La Plata', lat: -34.9214, lng: -57.9545 },
] as const

const RADIOS = [
  { value: '1000', label: '1 km' },
  { value: '2000', label: '2 km' },
  { value: '5000', label: '5 km' },
] as const
type Radio = (typeof RADIOS)[number]['value']

type Ubicacion = { lat: number; lng: number; nombre: string }
const CLAVE = 'gondola-ubicacion'

const distancia = (m: number) =>
  m < 1000
    ? `${Math.round(m / 10) * 10} m`
    : `${(m / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} km`

/**
 * Cerca tuyo: cuánto sale tu canasta en cada sucursal cercana, con los precios que informa
 * esa sucursal (no la típica de la cadena). Primero las que tienen todo, después la más barata.
 */
export function CercaTuyo() {
  const { canasta } = useCanasta()
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null)
  const [radio, setRadio] = useState<Radio>('2000')
  const [datos, setDatos] = useState<{ items: number; sucursales: SucursalCercana[] } | null>(null)
  const [cargando, setCargando] = useState(false)
  const [buscandoGps, setBuscandoGps] = useState(false)
  const [errorGps, setErrorGps] = useState<string | null>(null)
  const [elegida, setElegida] = useState<number | null>(null)

  // La última ubicación queda guardada en este navegador (no se manda a ningún lado más).
  useEffect(() => {
    const guardada = localStorage.getItem(CLAVE)
    if (guardada) {
      try {
        setUbicacion(JSON.parse(guardada) as Ubicacion)
      } catch {
        localStorage.removeItem(CLAVE)
      }
    }
  }, [])

  const elegir = (u: Ubicacion) => {
    setUbicacion(u)
    setElegida(null)
    localStorage.setItem(CLAVE, JSON.stringify(u))
  }

  const usarGps = () => {
    if (!navigator.geolocation) {
      setErrorGps('Este navegador no permite compartir la ubicación.')
      return
    }
    setBuscandoGps(true)
    setErrorGps(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscandoGps(false)
        elegir({ lat: pos.coords.latitude, lng: pos.coords.longitude, nombre: 'Tu ubicación' })
      },
      () => {
        setBuscandoGps(false)
        setErrorGps('No pudimos obtener tu ubicación. Elegí un barrio.')
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  }

  const firma = canasta ? canasta.items.map((i) => `${i.productoId}:${i.cantidad}`).join(',') : ''
  useEffect(() => {
    if (!canasta?.id || !ubicacion || canasta.items.length === 0) return
    const ctrl = new AbortController()
    setCargando(true)
    canastaApi
      .cerca(canasta.id, ubicacion.lat, ubicacion.lng, Number(radio), ctrl.signal)
      .then(setDatos)
      .catch(() => {})
      .finally(() => setCargando(false))
    return () => ctrl.abort()
  }, [canasta?.id, firma, ubicacion, radio])

  const nombres = useMemo(
    () =>
      new Map((canasta?.items ?? []).map((i) => [i.productoId, nombreLegible(i.nombre, i.marca)])),
    [canasta?.items],
  )

  if (canasta === null) return <Skeleton className="h-64 w-full rounded-panel" />
  if (!canasta || canasta.items.length === 0) {
    return (
      <div className="glass rounded-panel relative flex flex-col items-start gap-3 p-8">
        <span className="bg-fill grid size-12 place-items-center rounded-2xl">
          <Basket size={26} weight="light" />
        </span>
        <h2 className="font-display text-title font-semibold">Primero armá tu canasta</h2>
        <p className="text-ink-2 max-w-prose text-sm leading-relaxed">
          Con los productos que comprás, te mostramos cuánto sale todo en cada súper cerca tuyo.
        </p>
        <Link
          href="/canasta"
          className="bg-accent text-accent-ink etiqueta mt-2 rounded-full px-4 py-2.5 text-[12px]"
        >
          Ir a mi canasta
        </Link>
      </div>
    )
  }

  const sucursales = datos?.sucursales ?? []
  const completas = sucursales.filter((s) => s.tiene.length === datos?.items)
  const mejor = completas[0]
  const seleccionada = sucursales.find((s) => s.id === elegida) ?? mejor ?? sucursales[0]

  return (
    <div>
      {/* Ubicación y radio */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          type="button"
          onClick={usarGps}
          className="bg-accent text-accent-ink etiqueta flex items-center justify-center gap-2 rounded-full px-4 py-3 text-[12px]"
        >
          {buscandoGps ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : (
            <Crosshair size={16} weight="bold" />
          )}
          Usar mi ubicación
        </button>
        <label className="glass relative flex items-center rounded-full sm:w-60">
          <span className="sr-only">Barrio o localidad</span>
          <MapPin size={16} className="text-ink-3 pointer-events-none absolute left-4" />
          <select
            value={ZONAS.find((z) => z.nombre === ubicacion?.nombre)?.nombre ?? ''}
            onChange={(e) => {
              const z = ZONAS.find((x) => x.nombre === e.target.value)
              if (z) elegir({ ...z })
            }}
            className="etiqueta w-full cursor-pointer appearance-none bg-transparent py-3 pr-10 pl-10 text-[12px] outline-none"
          >
            <option value="" disabled>
              {ubicacion?.nombre === 'Tu ubicación' ? 'Tu ubicación' : 'Elegí un barrio'}
            </option>
            {ZONAS.map((z) => (
              <option key={z.nombre} value={z.nombre}>
                {z.nombre}
              </option>
            ))}
          </select>
          <CaretDown
            size={14}
            weight="bold"
            className="text-ink-3 pointer-events-none absolute right-4"
          />
        </label>
        <Segmented label="Distancia" options={RADIOS} value={radio} onChange={setRadio} />
      </div>
      {errorGps && <p className="text-sube mt-3 text-sm">{errorGps}</p>}
      <p className="text-ink-3 mt-3 text-xs">
        La ubicación queda en este navegador: solo se usa para buscar sucursales cercanas.
      </p>

      {!ubicacion ? (
        <div className="glass rounded-panel relative mt-8 p-8 text-center">
          <MapPin size={32} weight="light" className="text-ink-3 mx-auto" />
          <p className="font-display text-title mt-3 font-semibold">¿Dónde comprás?</p>
          <p className="text-ink-2 mt-1 text-sm">
            Compartí tu ubicación o elegí un barrio para ver los súper cercanos.
          </p>
        </div>
      ) : datos === null ? (
        <div className="mt-8 space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-card" />
          ))}
        </div>
      ) : sucursales.length === 0 ? (
        <div className="glass rounded-panel relative mt-8 p-8 text-center">
          <p className="font-display text-title font-semibold">Nada a {distancia(Number(radio))}</p>
          <p className="text-ink-2 mt-1 text-sm">Probá con una distancia mayor.</p>
        </div>
      ) : (
        <div
          className={`mt-8 grid gap-8 transition-opacity lg:grid-cols-[minmax(0,1fr)_24rem] ${cargando ? 'opacity-60' : ''}`}
        >
          <div className="min-w-0">
            {mejor && (
              <div className="bg-baja-fill rounded-panel mb-4 p-5">
                <p className="text-baja meta">La más barata con todo</p>
                <p className="nombre mt-1 text-lg">
                  {nombreCadena(mejor.cadena)} · {mejor.nombre}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
                  <Price value={mejor.total} size="md" />
                  <span className="text-ink-2 text-sm">a {distancia(mejor.distanciaM)}</span>
                  {completas.length > 1 && (
                    <span className="text-baja num text-sm font-semibold">
                      {formatoPrecio(completas.at(-1)!.total - mejor.total)} menos que la más cara
                    </span>
                  )}
                </div>
              </div>
            )}
            <ol className="space-y-2">
              {sucursales.map((s, i) => {
                const activa = s.id === seleccionada?.id
                const faltan = (datos?.items ?? 0) - s.tiene.length
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setElegida(s.id)}
                      aria-pressed={activa}
                      className={`glass relative flex w-full items-center gap-3 rounded-card py-3 pr-4 pl-3 text-left transition-shadow ${
                        activa ? 'ring-accent ring-2' : ''
                      }`}
                    >
                      <span className="text-ink-3 num w-6 text-center text-sm">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="nombre block truncate text-[15px]">
                          {nombreCadena(s.cadena)}
                        </span>
                        <span className="text-ink-3 block truncate text-xs">
                          {s.direccion ?? s.nombre} · {distancia(s.distanciaM)}
                        </span>
                        {faltan > 0 && (
                          <span className="text-sube block text-xs">
                            no tiene {faltan} de {datos?.items}
                          </span>
                        )}
                      </span>
                      <span className="text-right">
                        <span className={faltan > 0 ? 'text-ink-3' : ''}>
                          <Price value={s.total} size="sm" />
                        </span>
                        {s.totalConPromos < s.total - 1 && (
                          <span className="text-accent num block text-[11px]">
                            {formatoPrecio(s.totalConPromos)} con promos
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>

          <aside className="lg:sticky lg:top-6 lg:self-start">
            <Mapa
              centro={ubicacion}
              radio={Number(radio)}
              sucursales={sucursales}
              mejor={mejor?.id}
              seleccionada={seleccionada?.id}
              onElegir={setElegida}
            />
            <AnimatePresence mode="wait">
              {seleccionada && (
                <motion.div
                  key={seleccionada.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={spring.smooth}
                  className="glass rounded-panel relative mt-4 p-5"
                >
                  <p className="nombre text-lg">{nombreCadena(seleccionada.cadena)}</p>
                  <p className="text-ink-2 text-sm">
                    {seleccionada.direccion}
                    {seleccionada.localidad ? `, ${seleccionada.localidad}` : ''}
                  </p>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${seleccionada.lat},${seleccionada.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent etiqueta mt-3 inline-flex items-center gap-1.5 text-[12px]"
                  >
                    <NavigationArrow size={14} weight="fill" /> Cómo llegar
                  </a>
                  {(datos?.items ?? 0) > seleccionada.tiene.length && (
                    <div className="mt-4">
                      <p className="text-ink-3 meta mb-1.5">No informa hoy</p>
                      <ul className="text-ink-2 space-y-1 text-sm">
                        {canasta.items
                          .filter((it) => !seleccionada.tiene.includes(it.productoId))
                          .map((it) => (
                            <li key={it.productoId} className="truncate">
                              {nombres.get(it.productoId)}
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </aside>
        </div>
      )}
    </div>
  )
}

/**
 * Mini mapa sin teselas (nada que bajar de otro servidor): vos en el centro, el radio y cada
 * sucursal como un punto. Verde la más barata con todo; tocá un punto para ver su detalle.
 */
function Mapa({
  centro,
  radio,
  sucursales,
  mejor,
  seleccionada,
  onElegir,
}: {
  centro: Ubicacion
  radio: number
  sucursales: SucursalCercana[]
  mejor: number | undefined
  seleccionada: number | undefined
  onElegir: (id: number) => void
}) {
  const T = 300
  const r = T / 2 - 14
  // Proyección equirrectangular: alcanza para unos km.
  const mPorGradoLat = 111_320
  const mPorGradoLng = 111_320 * Math.cos((centro.lat * Math.PI) / 180)
  const xy = (s: { lat: number; lng: number }) => ({
    x: T / 2 + (((s.lng - centro.lng) * mPorGradoLng) / radio) * r,
    y: T / 2 - (((s.lat - centro.lat) * mPorGradoLat) / radio) * r,
  })
  return (
    <div className="glass rounded-panel relative p-3">
      <svg
        viewBox={`0 0 ${T} ${T}`}
        className="block w-full"
        role="img"
        aria-label="Mapa de sucursales cercanas"
      >
        <circle
          cx={T / 2}
          cy={T / 2}
          r={r}
          className="fill-[var(--fill)] stroke-[var(--hairline)]"
        />
        <circle
          cx={T / 2}
          cy={T / 2}
          r={r / 2}
          className="fill-none stroke-[var(--hairline)]"
          strokeDasharray="3 4"
        />
        {[...sucursales].reverse().map((s) => {
          const p = xy(s)
          const esMejor = s.id === mejor
          const activa = s.id === seleccionada
          return (
            <g key={s.id} onClick={() => onElegir(s.id)} className="cursor-pointer">
              <title>{`${nombreCadena(s.cadena)} · ${formatoPrecio(s.total)}`}</title>
              <circle
                cx={p.x}
                cy={p.y}
                r={activa ? 9 : esMejor ? 7 : 5}
                className={
                  esMejor
                    ? 'fill-[var(--baja)]'
                    : activa
                      ? 'fill-[var(--accent)]'
                      : 'fill-[var(--ink-3)]'
                }
                stroke="var(--canvas)"
                strokeWidth={2}
              />
            </g>
          )
        })}
        <circle
          cx={T / 2}
          cy={T / 2}
          r={6}
          className="fill-[var(--accent)]"
          stroke="white"
          strokeWidth={2.5}
        />
      </svg>
      <div className="text-ink-3 meta mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1.5">
          <span className="bg-accent size-2 rounded-full" /> {centro.nombre}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="bg-baja size-2 rounded-full" /> la más barata
        </span>
        <span>radio {distancia(radio)}</span>
      </div>
    </div>
  )
}
