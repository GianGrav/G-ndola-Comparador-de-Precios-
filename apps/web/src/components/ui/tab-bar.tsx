'use client'

import { Basket, ChartLineUp, House, MapPin, type Icon } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { useCanasta } from '@/components/canasta/contexto'
import { spring } from '@/lib/motion'

const ITEMS: { href: string; label: string; icon: Icon; pronto?: boolean }[] = [
  { href: '/', label: 'Inicio', icon: House },
  { href: '/cerca', label: 'Cerca', icon: MapPin },
  { href: '/canasta', label: 'Canasta', icon: Basket },
  { href: '/datos', label: 'Datos', icon: ChartLineUp },
]

/** Tab bar flotante, solo en mobile. */
export function TabBar() {
  const ruta = usePathname()
  const { canasta } = useCanasta()
  const enCanasta = canasta?.items.length ?? 0
  return (
    <nav
      aria-label="Secciones"
      className="glass fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex w-fit gap-1 rounded-full p-1.5 sm:hidden"
    >
      {ITEMS.map(({ href, label, icon: Icono, pronto }) => {
        const activo = href === '/' ? ruta === '/' : ruta.startsWith(href)
        const contenido = (
          <>
            {activo && (
              <motion.span
                layoutId="tab-activa"
                transition={spring.snappy}
                className="bg-fill-2 absolute inset-0 rounded-full"
              />
            )}
            <span className="relative">
              <Icono size={22} weight={activo ? 'fill' : 'light'} />
              {href === '/canasta' && enCanasta > 0 && (
                <span className="bg-accent text-accent-ink num absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold">
                  {enCanasta}
                </span>
              )}
            </span>
            <span className="etiqueta relative text-[10px]">{label}</span>
          </>
        )
        const clase = `relative flex w-[4.25rem] flex-col items-center gap-0.5 rounded-full py-1.5 ${
          activo ? 'text-ink' : 'text-ink-2'
        }`
        return pronto ? (
          <span key={href} aria-disabled className={`${clase} opacity-40`} title="Próximamente">
            {contenido}
          </span>
        ) : (
          <Link key={href} href={href} className={clase} aria-current={activo ? 'page' : undefined}>
            {contenido}
          </Link>
        )
      })}
    </nav>
  )
}
