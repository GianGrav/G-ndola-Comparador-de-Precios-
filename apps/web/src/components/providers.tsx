'use client'

import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'

import { spring } from '@/lib/motion'

/** reducedMotion="user": si el sistema pide menos movimiento, los springs pasan a cortes. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={spring.smooth}>
      {children}
    </MotionConfig>
  )
}
