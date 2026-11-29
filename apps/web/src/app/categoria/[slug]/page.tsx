import { ArrowLeft } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { NavPrincipal } from '@/components/canasta/enlace'
import { Explorar } from '@/components/categorias/explorar'
import { iconoCategoria } from '@/components/categorias/iconos'
import { ThemeToggle } from '@/components/ui/theme'
import { api, ApiError } from '@/lib/api'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ sub?: string; q?: string }>
}

async function rubro(slug: string) {
  try {
    return await api.rubro(slug)
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound()
    throw e
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await rubro((await params).slug)
  return { title: r.nombre }
}

export default async function RubroPagina({ params, searchParams }: Props) {
  const [{ slug }, { sub, q }] = await Promise.all([params, searchParams])
  const [r, { items: todas }] = await Promise.all([rubro(slug), api.categorias()])
  const Icono = iconoCategoria(r.slug)
  const subValido = r.subcategorias.some((s) => s.slug === sub) ? sub! : null
  const otros = todas.filter((c) => c.slug !== r.slug && c.productos > 0)

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 pb-32 sm:px-8 sm:pt-10">
      <header className="mb-8 flex items-center justify-between">
        <Link
          href="/"
          className="text-ink-2 hover:text-ink etiqueta inline-flex items-center gap-1.5 text-[13px]"
        >
          <ArrowLeft size={16} weight="bold" /> Inicio
        </Link>
        <div className="flex items-center gap-2">
          <NavPrincipal />
          <ThemeToggle />
        </div>
      </header>

      <div className="mb-8 flex items-center gap-4">
        <span className="bg-fill grid size-14 shrink-0 place-items-center rounded-2xl sm:size-16">
          <Icono size={30} weight="light" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-display font-semibold">{r.nombre}</h1>
          <p className="text-ink-2 num mt-1 text-sm">
            {r.productos.toLocaleString('es-AR')} productos con precio hoy en AMBA
            {r.subcategorias.length > 1 && ` · ${r.subcategorias.length} subcategorías`}
          </p>
        </div>
      </div>

      <Explorar key={r.slug} rubro={r} inicial={{ sub: subValido, q: q?.slice(0, 100) ?? null }} />

      <nav aria-label="Otras categorías" className="mt-16">
        {[
          { titulo: 'Otras categorías del súper', lista: otros.filter((c) => c.super) },
          {
            titulo: 'Más allá del súper',
            lista: otros.filter((c) => !c.super && c.slug !== 'otros'),
          },
        ].map(
          ({ titulo, lista }) =>
            lista.length > 0 && (
              <div key={titulo} className="mb-6">
                <h2 className="text-ink-3 meta mb-3">{titulo}</h2>
                <ul className="flex flex-wrap gap-2">
                  {lista.map((c) => {
                    const I = iconoCategoria(c.slug)
                    return (
                      <li key={c.slug}>
                        <Link
                          href={`/categoria/${c.slug}`}
                          className="bg-fill hover:bg-fill-2 etiqueta flex items-center gap-1.5 rounded-full py-2 pr-3.5 pl-2.5 text-[12px] transition-colors"
                        >
                          <I size={16} weight="light" aria-hidden /> {c.nombre}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ),
        )}
      </nav>
    </main>
  )
}
