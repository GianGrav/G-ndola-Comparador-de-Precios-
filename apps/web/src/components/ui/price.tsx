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
}: {
  value: number | null
  label?: string
  variant?: 'text' | 'pill'
}) {
  if (value == null) {
    return (
      <span className="num text-ink-3 text-sm">
        — {label && <span className="text-ink-3">{label}</span>}
      </span>
    )
  }
  const sube = value > 0.0005
  const baja = value < -0.0005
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
      {formatoPorcentaje(value)}
      {label && <span className="text-ink-3 font-normal">{label}</span>}
    </span>
  )
}
