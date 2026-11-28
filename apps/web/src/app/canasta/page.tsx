import { ArrowLeft } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'

import { MiCanasta } from '@/components/canasta/mi-canasta'
import { ThemeToggle } from '@/components/ui/theme'
import { api } from '@/lib/api'

export const metadata: Metadata = { title: 'Mi canasta' }

export default async function CanastaPagina() {
  // Los rubros ordenan los productos de la canasta en grupos.
  const categorias = await api
    .categorias()
    .then((r) => r.items)
    .catch(() => [])
  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 pb-32 sm:px-8 sm:pt-10">
      {/* En desktop no hay barra de pestañas: la vuelta al inicio va acá. */}
      <header className="mb-8 flex items-center justify-between">
        <Link
          href="/"
          className="bg-fill hover:bg-fill-2 etiqueta inline-flex items-center gap-1.5 rounded-full py-2 pr-4 pl-3 text-[12px] transition-colors"
        >
          <ArrowLeft size={15} weight="bold" /> Inicio
        </Link>
        <ThemeToggle />
      </header>
      <h1 className="font-display text-display mb-8 font-semibold">Mi canasta</h1>
      <MiCanasta categorias={categorias} />
    </main>
  )
}
