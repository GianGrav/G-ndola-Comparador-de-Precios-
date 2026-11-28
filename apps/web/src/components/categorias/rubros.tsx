'use client'

import Link from 'next/link'

import type { Categoria } from '@/lib/api'

import { iconoCategoria } from './iconos'

/**
 * "Explorá por rubro": otra forma de buscar, sin escribir. Una fila de píldoras que se desliza
 * en mobile y se acomoda en varias líneas en desktop. Primero los rubros del súper.
 */
export function Rubros({ categorias }: { categorias: Categoria[] }) {
  const visibles = categorias.filter((c) => c.productos > 0 && c.slug !== 'otros')
  return (
    <section aria-labelledby="rubros" className="mt-10">
      <h2 id="rubros" className="font-display mb-3 text-lg font-semibold tracking-[-0.02em]">
        Explorá por rubro
      </h2>
      <ul className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {visibles.map((c) => {
          const Icono = iconoCategoria(c.slug)
          return (
            <li key={c.slug} className="shrink-0">
              <Link
                href={`/rubro/${c.slug}`}
                className={`hover:bg-fill-2 flex items-center gap-2 rounded-full py-2 pr-4 pl-3 text-sm font-medium transition-colors ${
                  c.super ? 'bg-fill text-ink' : 'text-ink-2 border-hairline border'
                }`}
              >
                <Icono size={18} weight="light" aria-hidden />
                {c.nombre}
                <span className="text-ink-3 num text-xs font-normal">
                  {c.productos.toLocaleString('es-AR')}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
