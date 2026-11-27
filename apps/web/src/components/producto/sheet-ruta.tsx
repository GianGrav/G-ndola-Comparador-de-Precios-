'use client'

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

import { Sheet } from '@/components/ui/sheet'

/** Sheet atado a la URL: cerrarlo es volver atrás en el historial. */
export function SheetRuta({ children, label }: { children: ReactNode; label: string }) {
  const router = useRouter()
  return (
    <Sheet label={label} onClose={() => router.back()}>
      {children}
    </Sheet>
  )
}
