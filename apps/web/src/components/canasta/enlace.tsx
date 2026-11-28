'use client'

import { Basket, ChartLineUp, MapPin } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'

import { Price } from '@/components/ui/price'
import { nombreCadena } from '@/lib/format'
import { spring } from '@/lib/motion'

import { useCanasta } from './contexto'

/** Navegación del encabezado en desktop (en mobile está la tab bar). */
export function NavPrincipal() {
  const clase =
    'text-ink-2 hover:text-ink hover:bg-fill etiqueta hidden items-center gap-1.5 rounded-full px-3 py-2 text-[12px] transition-colors sm:flex'
  return (
    <nav aria-label="Secciones" className="flex items-center gap-1">
      <Link href="/cerca" className={clase}>
        <MapPin size={16} /> Cerca tuyo
      </Link>
      <Link href="/datos" className={clase}>
        <ChartLineUp size={16} /> Datos
      </Link>
      <EnlaceCanasta />
    </nav>
  )
}

/** Acceso a la canasta en el encabezado (desktop; en mobile está la tab bar). */
export function EnlaceCanasta() {
  const { canasta } = useCanasta()
  const n = canasta?.items.length ?? 0
  return (
    <Link
      href="/canasta"
      className="glass text-ink-2 hover:text-ink relative hidden items-center gap-2 rounded-full py-2 pr-4 pl-3 text-sm font-medium transition-colors sm:flex"
    >
      <Basket size={18} weight="light" />
      Mi canasta
      <AnimatePresence>
        {n > 0 && (
          <motion.span
            key={n}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={spring.snappy}
            className="bg-accent text-accent-ink num grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold"
          >
            {n}
          </motion.span>
        )}
      </AnimatePresence>
    </Link>
  )
}

/** En el inicio: la cifra de tu canasta, si ya armaste una. */
export function CanastaDestacada() {
  const { canasta } = useCanasta()
  if (canasta === null) return null
  if (!canasta || canasta.items.length === 0) {
    // Sin canasta: en mobile no ocupa lugar; en desktop invita a armarla (columna derecha).
    return (
      <Link
        href="/canasta"
        className="glass rounded-panel relative hidden flex-col gap-2 p-6 transition-transform active:scale-[0.99] lg:flex"
      >
        <p className="font-display text-title font-semibold">Armá tu canasta</p>
        <p className="text-ink-2 text-sm leading-relaxed">
          Sumá lo que comprás seguido y mirá cuánto sale, en qué cadena conviene y si sube más que
          la inflación.
        </p>
        <span className="text-accent etiqueta mt-2 text-[12px]">Empezar →</span>
      </Link>
    )
  }
  return (
    <Link
      href="/canasta"
      className="glass rounded-panel relative mb-10 flex items-end justify-between gap-4 p-6 transition-transform active:scale-[0.99] lg:mb-0"
    >
      <div>
        <p className="text-ink-2 text-sm font-medium">Tu canasta hoy</p>
        <Price value={canasta.total} size="lg" />
        <p className="text-ink-3 num mt-1 text-sm">
          {canasta.items.length} {canasta.items.length === 1 ? 'producto' : 'productos'}
          {canasta.porCadena[0] && canasta.porCadena[0].faltantes === 0
            ? ' · más barata hoy en '
            : ''}
          {canasta.porCadena[0]?.faltantes === 0 && (
            <span className="text-ink-2">{nombreCadena(canasta.porCadena[0].cadena)}</span>
          )}
        </p>
      </div>
      <span className="text-accent shrink-0 text-sm font-semibold">Ver →</span>
    </Link>
  )
}
