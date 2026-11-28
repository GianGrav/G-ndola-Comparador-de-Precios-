'use client'

import { scaleLinear } from 'd3-scale'
import { area, curveMonotoneX, line } from 'd3-shape'
import { motion, useReducedMotion } from 'motion/react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'

import { formatoFechaCorta } from '@/lib/format'

export interface Punto {
  fecha: string
  valor: number
}

/**
 * Gráfico estilo Stocks: línea con área tenue, referencia punteada en el primer valor y scrub
 * (arrastrar o usar ← → con foco) que informa el punto activo a `onScrub`.
 * El color dice la tendencia del período: verde si bajó, rojo si subió.
 */
export function PriceChart({
  puntos,
  alto = 200,
  onScrub,
}: {
  puntos: Punto[]
  alto?: number
  onScrub?: (p: Punto | null) => void
}) {
  const caja = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(0)
  const [activo, setActivo] = useState<number | null>(null)
  const reducir = useReducedMotion()
  // useId trae caracteres (":", "«") que no sirven dentro de url(#...).
  const gid = `grad-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  useEffect(() => {
    if (!caja.current) return
    const ro = new ResizeObserver(([e]) => setAncho(e!.contentRect.width))
    ro.observe(caja.current)
    return () => ro.disconnect()
  }, [])

  const margen = { arriba: 16, abajo: 24 }
  const geo = useMemo(() => {
    if (puntos.length === 0 || ancho === 0) return null
    const valores = puntos.map((p) => p.valor)
    const min = Math.min(...valores)
    const max = Math.max(...valores)
    // Escala mínima de ±2 % del valor: sin esto, un +0,03 % llena todo el alto y parece una
    // suba enorme. Los cambios chicos se tienen que ver chicos.
    const medio = (max + min) / 2
    const media = Math.max((max - min) / 2, Math.abs(medio) * 0.02, 1) * 1.25
    const x = scaleLinear()
      .domain([0, Math.max(puntos.length - 1, 1)])
      .range([0, ancho])
    const y = scaleLinear()
      .domain([medio - media, medio + media])
      .range([alto - margen.abajo, margen.arriba])
    const linea = line<Punto>()
      .x((_, i) => x(i))
      .y((p) => y(p.valor))
      .curve(curveMonotoneX)
    const relleno = area<Punto>()
      .x((_, i) => x(i))
      .y0(alto - margen.abajo)
      .y1((p) => y(p.valor))
      .curve(curveMonotoneX)
    return { x, y, d: linea(puntos) ?? '', a: relleno(puntos) ?? '' }
  }, [puntos, ancho, alto, margen.abajo, margen.arriba])

  const primero = puntos[0]?.valor ?? 0
  const ultimo = puntos.at(-1)?.valor ?? 0
  const tendencia =
    ultimo > primero ? 'var(--sube)' : ultimo < primero ? 'var(--baja)' : 'var(--ink-2)'

  const mover = (i: number | null) => {
    setActivo(i)
    onScrub?.(i == null ? null : (puntos[i] ?? null))
  }
  const indiceEn = (e: PointerEvent<SVGSVGElement>) => {
    if (!geo) return null
    const r = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(puntos.length - 1, Math.round(geo.x.invert(e.clientX - r.left))))
  }
  const teclado = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const base = activo ?? puntos.length - 1
    mover(Math.max(0, Math.min(puntos.length - 1, base + (e.key === 'ArrowLeft' ? -1 : 1))))
  }

  const p = activo != null ? puntos[activo] : null
  const etiquetas = puntos.length > 1 ? [puntos[0]!, puntos.at(-1)!] : []

  return (
    <div ref={caja} className="relative w-full select-none" style={{ height: alto }}>
      {geo && (
        <svg
          width={ancho}
          height={alto}
          role="img"
          aria-label={`Evolución del precio: de ${primero} a ${ultimo}`}
          tabIndex={0}
          className="touch-none overflow-visible outline-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            mover(indiceEn(e))
          }}
          onPointerMove={(e) => (e.buttons > 0 || e.pointerType === 'mouse') && mover(indiceEn(e))}
          onPointerLeave={() => mover(null)}
          onPointerUp={(e) => e.pointerType !== 'mouse' && mover(null)}
          onKeyDown={teclado}
          onBlur={() => mover(null)}
        >
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={tendencia} stopOpacity={0.22} />
              <stop offset="100%" stopColor={tendencia} stopOpacity={0} />
            </linearGradient>
          </defs>
          <line
            x1={0}
            x2={ancho}
            y1={geo.y(primero)}
            y2={geo.y(primero)}
            stroke="var(--ink-3)"
            strokeDasharray="2 4"
            strokeWidth={1}
          />
          <motion.path
            d={geo.a}
            fill={`url(#${gid})`}
            initial={reducir ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.3 }}
          />
          <motion.path
            d={geo.d}
            fill="none"
            stroke={tendencia}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reducir ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ type: 'spring', stiffness: 60, damping: 20 }}
          />
          {p && activo != null && (
            <g>
              <line
                x1={geo.x(activo)}
                x2={geo.x(activo)}
                y1={margen.arriba - 8}
                y2={alto - margen.abajo}
                stroke="var(--ink-2)"
                strokeWidth={1}
              />
              <circle
                cx={geo.x(activo)}
                cy={geo.y(p.valor)}
                r={9}
                fill={tendencia}
                opacity={0.18}
              />
              <circle
                cx={geo.x(activo)}
                cy={geo.y(p.valor)}
                r={4.5}
                fill={tendencia}
                stroke="var(--canvas)"
                strokeWidth={2}
              />
            </g>
          )}
          {etiquetas.map((e, i) => (
            <text
              key={e.fecha}
              x={i === 0 ? 0 : ancho}
              y={alto - 4}
              textAnchor={i === 0 ? 'start' : 'end'}
              className="num fill-ink-3 text-[11px]"
            >
              {formatoFechaCorta(e.fecha)}
            </text>
          ))}
        </svg>
      )}
    </div>
  )
}
