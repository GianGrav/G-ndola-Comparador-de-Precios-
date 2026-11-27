'use client'

import { animate, useMotionValue, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'

import { formatoPorcentaje, partesPrecio } from '@/lib/format'
import { spring } from '@/lib/motion'

/**
 * Precio protagonista: tabular, signo pesos chico, centavos elevados y más livianos.
 * Al cambiar el valor hace count-up con spring (el texto se actualiza sin re-render).
 */
export function Price({
  value,
  size = 'md',
  className = '',
}: {
  value: number
  size?: 'sm' | 'md' | 'lg' | 'hero'
  className?: string
}) {
  const entero = useRef<HTMLSpanElement>(null)
  const centavos = useRef<HTMLSpanElement>(null)
  const mv = useMotionValue(value)
  const reducir = useReducedMotion()

  useEffect(() => {
    const pintar = (v: number) => {
      const p = partesPrecio(v)
      if (entero.current) entero.current.textContent = p.entero
      if (centavos.current) centavos.current.textContent = p.centavos ? `,${p.centavos}` : ''
    }
    if (reducir) {
      mv.set(value)
      pintar(value)
      return
    }
    const ctrl = animate(mv, value, { ...spring.number, onUpdate: pintar })
    return () => ctrl.stop()
  }, [value, mv, reducir])

  const p = partesPrecio(value)
  const tamanos = {
    sm: 'text-base font-semibold',
    md: 'text-title font-semibold',
    lg: 'text-display font-semibold',
    hero: 'text-hero font-bold',
  }
  return (
    <span className={`num font-display inline-flex items-baseline ${tamanos[size]} ${className}`}>
      <span className="mr-[0.12em] text-[0.55em] font-medium opacity-55">$</span>
      <span ref={entero}>{p.entero}</span>
      <span ref={centavos} className="self-start pt-[0.12em] text-[0.45em] font-medium opacity-55">
        {p.centavos ? `,${p.centavos}` : ''}
      </span>
    </span>
  )
}

/** Variación con significado: baja en verde, sube en rojo. Sin datos, un guion. */
export function Delta({
  value,
  label,
  variant = 'text',
  decimales = 1,
}: {
  value: number | null
  label?: string
  variant?: 'text' | 'pill'
  /** 2 para variaciones chicas (índices): con 1, +0,01 % se ve como 0. */
  decimales?: 1 | 2
}) {
  if (value == null) {
    return (
      <span className="num text-ink-3 text-sm">
        — {label && <span className="text-ink-3">{label}</span>}
      </span>
    )
  }
  const umbral = decimales === 2 ? 0.00005 : 0.0005
  const sube = value > umbral
  const baja = value < -umbral
  const color = sube ? 'text-sube' : baja ? 'text-baja' : 'text-ink-2'
  const fondo = sube ? 'bg-sube-fill' : baja ? 'bg-baja-fill' : 'bg-fill'
  const flecha = sube ? '▲' : baja ? '▼' : '='
  return (
    <span
      className={`num inline-flex items-center gap-1 text-sm font-medium ${color} ${
        variant === 'pill' ? `${fondo} rounded-chip px-2 py-0.5` : ''
      }`}
    >
      <span className="text-[0.65em]" aria-hidden>
        {flecha}
      </span>
      {formatoPorcentaje(value, decimales)}
      {label && <span className="text-ink-3 font-normal">{label}</span>}
    </span>
  )
}

const enteros = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

/**
 * Cifra entera protagonista (cantidades, no precios) con count-up desde 0 al montarse y
 * spring al cambiar. El texto inicial ya es el valor final: sin JS o con movimiento reducido,
 * se ve el número correcto.
 */
export function Cifra({ value, className = '' }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const mv = useMotionValue(0)
  const reducir = useReducedMotion()
  useEffect(() => {
    if (reducir) return
    const pintar = (v: number) => {
      if (ref.current) ref.current.textContent = enteros.format(Math.round(v))
    }
    const ctrl = animate(mv, value, { ...spring.number, onUpdate: pintar })
    return () => ctrl.stop()
  }, [value, mv, reducir])
  return (
    <span ref={ref} className={`num ${className}`}>
      {enteros.format(value)}
    </span>
  )
}
