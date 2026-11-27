import type { Transition } from 'motion/react'

/**
 * Springs del sistema. Nada de fades genéricos con easing lineal: todo lo que se mueve, se
 * mueve con física. `MotionConfig reducedMotion="user"` los anula si el sistema lo pide.
 */
export const spring = {
  /** Controles: thumb del segmented control, chips. */
  snappy: { type: 'spring', stiffness: 520, damping: 42, mass: 0.8 },
  /** Elementos que cambian de lugar (layout, listas). */
  smooth: { type: 'spring', stiffness: 300, damping: 34 },
  /** Sheets: suben con algo de peso. */
  sheet: { type: 'spring', stiffness: 360, damping: 40, mass: 1 },
  /** Cifras: count-up. */
  number: { type: 'spring', stiffness: 90, damping: 22, mass: 1 },
} satisfies Record<string, Transition>
