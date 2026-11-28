import type { Metadata } from 'next'
import Link from 'next/link'

import { MiCanasta } from '@/components/canasta/mi-canasta'
import { ThemeToggle } from '@/components/ui/theme'

export const metadata: Metadata = { title: 'Mi canasta' }

export default function CanastaPagina() {
  return (
    <main className="mx-auto max-w-3xl px-5 pt-6 pb-32 sm:pt-10">
      <header className="mb-8 flex items-center justify-between">
        <Link href="/" className="font-display text-lg font-semibold tracking-[-0.03em]">
          Góndola
        </Link>
        <ThemeToggle />
      </header>
      <h1 className="font-display text-display mb-6 font-semibold">Mi canasta</h1>
      <MiCanasta />
    </main>
  )
}
