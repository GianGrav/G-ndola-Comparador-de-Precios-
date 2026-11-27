import { Search } from '@/components/search'
import { ThemeToggle } from '@/components/ui/theme'
import { api } from '@/lib/api'
import { formatoFechaLarga } from '@/lib/format'

export default async function Home() {
  const salud = await api.health().catch(() => null)
  const fecha = salud?.ultimaIngestaOk

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pt-6 pb-32 sm:pt-10">
      <header className="flex items-center justify-between">
        <span className="font-display text-lg font-semibold tracking-[-0.03em]">Góndola</span>
        <ThemeToggle />
      </header>

      <section className="mt-[14vh] sm:mt-[18vh]">
        <p className="text-ink-2 num mb-3 text-sm font-medium">
          {fecha
            ? `Precios de AMBA al ${formatoFechaLarga(fecha)}`
            : 'Precios de supermercados de AMBA'}
        </p>
        <h1 className="font-display text-display mb-8 font-semibold text-balance">
          ¿Cuánto sale hoy?
        </h1>
        <Search />
      </section>

      <footer className="text-ink-3 mt-auto pt-24 text-xs leading-relaxed">
        Datos oficiales del Sistema Electrónico de Publicidad de Precios Argentinos (SEPA),
        publicados por la Secretaría de Comercio en datos.gob.ar.
      </footer>
    </main>
  )
}
