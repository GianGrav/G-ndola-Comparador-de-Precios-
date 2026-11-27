'use client'

import { motion } from 'motion/react'
import { useId } from 'react'

import { spring } from '@/lib/motion'

/** Segmented control estilo iOS: el thumb se desliza entre opciones con un spring. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className = '',
}: {
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  const id = useId()
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`bg-fill inline-grid grid-flow-col auto-cols-fr rounded-control p-0.5 ${className}`}
    >
      {options.map((o) => {
        const activo = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onChange(o.value)}
            className={`num relative rounded-[calc(var(--radius-control)-2px)] px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              activo ? 'text-ink' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {activo && (
              <motion.span
                layoutId={`thumb-${id}`}
                transition={spring.snappy}
                className="absolute inset-0 rounded-[inherit] bg-[var(--glass-bg-thick)] shadow-[0_1px_2px_oklch(0_0_0/0.12),inset_0_0_0_0.5px_var(--hairline)] dark:bg-[oklch(1_0_0/0.16)]"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}
