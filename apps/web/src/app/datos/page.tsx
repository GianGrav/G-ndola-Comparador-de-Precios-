import { ArrowLeft } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'

import { NavPrincipal } from '@/components/canasta/enlace'
import { PanelDatos } from '@/components/datos/panel'
import { ThemeToggle } from '@/components/ui/theme'
import { api, type Periodo } from '@/lib/api'

export const metadata: Metadata = { title: 'Datos' }

async function periodo(p: Periodo) {
  try {
    const [rubros, mercado] = await Promise.all([api.indiceRubros(p), api.mercado(p, 'super')])
    return { rubros, mercado }
  } catch {
    return null
  }
}

export default async function DatosPagina() {
  const hace14Meses = new Date(Date.now() - 430 * 86_400_000).toISOString().slice(0, 10)
  const [d7, d30, ipc] = await Promise.all([
    periodo('7'),
    periodo('30'),
    api
      .ipc(hace14Meses)
      .then((r) => r.series)
      .catch(() => []),
  ])
  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 pb-32 sm:px-8 sm:pt-10">
      <header className="mb-8 flex items-center justify-between">
        <Link
          href="/"
          className="bg-fill hover:bg-fill-2 etiqueta inline-flex items-center gap-1.5 rounded-full py-2 pr-4 pl-3 text-[12px] transition-colors"
        >
          <ArrowLeft size={15} weight="bold" /> Inicio
        </Link>
        <div className="flex items-center gap-2">
          <NavPrincipal />
          <ThemeToggle />
        </div>
      </header>
      <h1 className="font-display text-display mb-2 font-semibold">Datos</h1>
      <PanelDatos porPeriodo={{ '7': d7, '30': d30 }} ipc={ipc} />
    </main>
  )
}
