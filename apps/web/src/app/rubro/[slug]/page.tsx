import { ArrowLeft } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { EnlaceCanasta } from '@/components/canasta/enlace'
import { Explorar } from '@/components/categorias/explorar'
import { iconoCategoria } from '@/components/categorias/iconos'
import { ThemeToggle } from '@/components/ui/theme'
import { api } from '@/lib/api'

type Props = { params: Promise<{ slug: string }> }

async function rubro(slug: string) {
  const { items } = await api.categorias()
  const c = items.find((x) => x.slug === slug)
  if (!c) notFound()
  return { categoria: c, todas: items }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { categoria } = await rubro((await params).slug)
  return { title: categoria.nombre }
}

export default async function RubroPagina({ params }: Props) {
  const { categoria, todas } = await rubro((await params).slug)
  const Icono = iconoCategoria(categoria.slug)
  const otros = todas.filter((c) => c.super && c.slug !== categoria.slug && c.productos > 0)

  return (
    <main className="mx-auto max-w-3xl px-5 pt-6 pb-32 sm:pt-10">
      <header className="mb-8 flex items-center justify-between">
        <Link
          href="/"
          className="text-ink-2 hover:text-ink inline-flex items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft size={16} weight="bold" /> Inicio
        </Link>
        <div className="flex items-center gap-2">
          <EnlaceCanasta />
          <ThemeToggle />
        </div>
      </header>

      <div className="mb-6 flex items-center gap-4">
        <span className="bg-fill grid size-14 shrink-0 place-items-center rounded-2xl">
          <Icono size={30} weight="light" aria-hidden />
        </span>
        <div>
          <h1 className="font-display text-display font-semibold">{categoria.nombre}</h1>
          <p className="text-ink-2 num text-sm">
            {categoria.productos.toLocaleString('es-AR')} productos con precio hoy en AMBA
          </p>
        </div>
      </div>

      <Explorar categoria={categoria.slug} />

      <nav aria-label="Otros rubros" className="mt-12">
        <h2 className="text-ink-3 mb-3 text-xs font-semibold tracking-[0.08em] uppercase">
          Otros rubros
        </h2>
        <ul className="flex flex-wrap gap-2">
          {otros.map((c) => {
            const I = iconoCategoria(c.slug)
            return (
              <li key={c.slug}>
                <Link
                  href={`/rubro/${c.slug}`}
                  className="bg-fill hover:bg-fill-2 flex items-center gap-1.5 rounded-full py-1.5 pr-3.5 pl-2.5 text-sm transition-colors"
                >
                  <I size={16} weight="light" aria-hidden /> {c.nombre}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </main>
  )
}
