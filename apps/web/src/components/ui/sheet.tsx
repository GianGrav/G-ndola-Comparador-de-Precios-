'use client'

import { X } from '@phosphor-icons/react'
import { motion, useDragControls, useReducedMotion, type PanInfo } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { spring } from '@/lib/motion'

/**
 * Sheet que sube desde abajo (en desktop queda flotando, centrado). Se cierra arrastrando
 * desde la manija, con Escape, tocando afuera o con el botón.
 *
 * El cierre anima primero y recién después llama a `onClose` (que suele ser `router.back()`):
 * si el router desmonta el sheet antes, no hay animación de salida.
 */
export function Sheet({
  children,
  onClose,
  label,
}: {
  children: ReactNode
  onClose: () => void
  label: string
}) {
  const [cerrando, setCerrando] = useState(false)
  const controles = useDragControls()
  const panel = useRef<HTMLDivElement>(null)
  const reducir = useReducedMotion()

  const cerrar = useCallback(() => {
    if (reducir) onClose()
    else setCerrando(true)
  }, [onClose, reducir])

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previo?.focus?.()
    }
  }, [cerrar])

  const alSoltar = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 140 || info.velocity.y > 700) cerrar()
  }

  return (
    <div className="fixed inset-0 z-50">
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-[oklch(0.15_0.01_60/0.28)] dark:bg-[oklch(0_0_0/0.5)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: cerrando ? 0 : 1 }}
        transition={{ duration: 0.25 }}
        onClick={cerrar}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="glass glass-thick rounded-t-sheet absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] max-w-3xl flex-col outline-none sm:bottom-6 sm:max-h-[86dvh] sm:rounded-sheet"
        initial={{ y: '100%' }}
        animate={{ y: cerrando ? '110%' : 0 }}
        transition={spring.sheet}
        onAnimationComplete={() => cerrando && onClose()}
        drag="y"
        dragListener={false}
        dragControls={controles}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.7 }}
        onDragEnd={alSoltar}
      >
        <div
          className="flex shrink-0 cursor-grab touch-none items-center justify-center pt-2.5 pb-1 active:cursor-grabbing"
          onPointerDown={(e) => controles.start(e)}
        >
          <span className="bg-ink-3 h-1.5 w-10 rounded-full opacity-60" />
        </div>
        <button
          type="button"
          onClick={cerrar}
          aria-label="Cerrar"
          className="bg-fill text-ink-2 hover:text-ink absolute top-4 right-4 z-10 grid size-8 place-items-center rounded-full transition-colors"
        >
          <X size={16} weight="bold" />
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </motion.div>
    </div>
  )
}
