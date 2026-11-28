import { ArrowLeft } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'

import { CercaTuyo } from '@/components/cerca/cerca-tuyo'
import { ThemeToggle } from '@/components/ui/theme'

export const metadata: Metadata = { title: 'Cerca tuyo' }

export default function CercaPagina() {
  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 pb-32 sm:px-8 sm:pt-10">
      <header className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="bg-fill hover:bg-fill-2 etiqueta inline-flex items-center gap-1.5 rounded-full py-2 pr-4 pl-3 text-[12px] transition-colors"
          >
            <ArrowLeft size={15} weight="bold" /> Inicio
          </Link>
          <Link
            href="/canasta"
            className="text-ink-2 hover:text-ink etiqueta rounded-full px-3 py-2 text-[12px]"
          >
            Mi canasta
          </Link>
        </div>
        <ThemeToggle />
      </header>
      <h1 className="font-display text-display font-semibold">Cerca tuyo</h1>
      <p className="text-ink-2 mt-2 mb-8 max-w-prose text-sm">
        Cuánto sale tu canasta en cada súper cercano, con los precios que informa esa sucursal hoy.
      </p>
      <CercaTuyo />
    </main>
  )
}
