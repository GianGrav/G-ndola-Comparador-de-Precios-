import Link from 'next/link'

import type { Categoria } from '@/lib/api'

import { iconoCategoria } from './iconos'

// Columnas de la grilla por breakpoint (deben coincidir con las clases de abajo).
const COLUMNAS = { base: 3, sm: 4, lg: 7 } as const
// Clases literales para que Tailwind las genere.
const SPAN = {
  base: ['', 'col-span-1', 'col-span-2', 'col-span-3'],
  sm: ['', 'sm:col-span-1', 'sm:col-span-2', 'sm:col-span-3', 'sm:col-span-4'],
  lg: [
    '',
    'lg:col-span-1',
    'lg:col-span-2',
    'lg:col-span-3',
    'lg:col-span-4',
    'lg:col-span-5',
    'lg:col-span-6',
    'lg:col-span-7',
  ],
}
/** Cuántas columnas ocupa la primera baldosa para que la grilla cierre sin huecos. */
const ancho = (n: number, cols: number) => cols - ((n - 1) % cols)

/**
 * "Explorá por categoría": otra forma de buscar, sin escribir. Los rubros del súper como grilla de
 * baldosas (3 por fila en mobile, 7 en desktop; la primera se estira para no dejar huecos) y, aparte, lo que no es súper (ropa,
 * hogar, tecnología...) para que se sepa dónde quedó.
 */
export function Rubros({ categorias }: { categorias: Categoria[] }) {
  const visibles = categorias.filter((c) => c.productos > 0 && c.slug !== 'otros')
  const delSuper = visibles.filter((c) => c.super)
  const resto = visibles.filter((c) => !c.super)
  return (
    <section aria-labelledby="categorias" className="mt-14">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="categorias" className="font-display text-title font-semibold">
          Explorá por categoría
        </h2>
        <p className="text-ink-3 meta hidden sm:block">sin escribir: elegí y filtrá</p>
      </div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-7">
        {delSuper.map((c, i) => {
          const Icono = iconoCategoria(c.slug)
          // La primera (el rubro más grande) se estira lo justo para completar la última fila.
          const span =
            i === 0
              ? [
                  SPAN.base[ancho(delSuper.length, COLUMNAS.base)],
                  SPAN.sm[ancho(delSuper.length, COLUMNAS.sm)],
                  SPAN.lg[ancho(delSuper.length, COLUMNAS.lg)],
                ].join(' ')
              : ''
          return (
            <li key={c.slug} className={span}>
              <Link
                href={`/categoria/${c.slug}`}
                className="glass rounded-card group relative flex h-full min-h-28 flex-col gap-3 p-3 transition-transform active:scale-[0.97] sm:p-4"
              >
                <Icono
                  size={28}
                  weight="light"
                  className="text-ink-2 group-hover:text-ink transition-colors"
                  aria-hidden
                />
                <span className="mt-auto">
                  <span className="nombre block text-[13px] leading-tight sm:text-sm">
                    {c.nombre}
                  </span>
                  <span className="text-ink-3 num mt-0.5 block text-[11px]">
                    {c.productos.toLocaleString('es-AR')}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>

      {resto.length > 0 && (
        <div className="mt-6">
          <h3 className="text-ink-3 meta mb-2.5">Más allá del súper</h3>
          <ul className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
            {resto.map((c) => {
              const Icono = iconoCategoria(c.slug)
              return (
                <li key={c.slug} className="shrink-0">
                  <Link
                    href={`/categoria/${c.slug}`}
                    className="border-hairline hover:bg-fill etiqueta flex h-full items-center gap-2 rounded-full border py-2 pr-4 pl-3 text-[12px] transition-colors sm:rounded-card sm:py-3"
                  >
                    <Icono size={17} weight="light" aria-hidden />
                    {c.nombre}
                    <span className="text-ink-3 num ml-auto pl-1 text-[11px] font-normal">
                      {c.productos.toLocaleString('es-AR')}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
