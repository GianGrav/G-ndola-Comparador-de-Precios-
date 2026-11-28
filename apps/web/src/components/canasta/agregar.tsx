'use client'

import { Basket, Minus, Plus, Trash } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'

import { spring } from '@/lib/motion'

import { useCanasta } from './contexto'

/**
 * Botón para sumar un producto a la canasta. Si ya está, se transforma en un stepper
 * (− cantidad +); en 1, el "−" quita el producto.
 */
export function AgregarACanasta({
  productoId,
  variante = 'grande',
}: {
  productoId: number
  variante?: 'grande' | 'compacto'
}) {
  const { cantidadDe, poner, quitar } = useCanasta()
  const cantidad = cantidadDe(productoId)
  const compacto = variante === 'compacto'
  const parar = (e: React.MouseEvent) => {
    // Dentro de un Link (resultados de búsqueda): que no navegue.
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {cantidad === 0 ? (
        <motion.button
          key="agregar"
          type="button"
          layout
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={spring.snappy}
          onClick={(e) => {
            parar(e)
            void poner(productoId, 1)
          }}
          aria-label="Agregar a mi canasta"
          className={
            compacto
              ? 'bg-fill text-ink-2 hover:bg-fill-2 hover:text-ink grid size-9 place-items-center rounded-full transition-colors'
              : 'bg-accent text-accent-ink flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold active:scale-[0.97]'
          }
        >
          {compacto ? (
            <Plus size={16} weight="bold" />
          ) : (
            <>
              <Basket size={18} weight="bold" /> Agregar a mi canasta
            </>
          )}
        </motion.button>
      ) : (
        <motion.div
          key="stepper"
          layout
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={spring.snappy}
          onClick={parar}
          className={`bg-fill flex w-fit shrink-0 items-center rounded-full ${compacto ? 'p-0.5' : 'p-1'}`}
        >
          <button
            type="button"
            onClick={() =>
              cantidad <= 1 ? void quitar(productoId) : void poner(productoId, cantidad - 1)
            }
            aria-label={cantidad <= 1 ? 'Quitar de la canasta' : 'Uno menos'}
            className={`hover:bg-fill-2 grid place-items-center rounded-full ${compacto ? 'size-8' : 'size-9'}`}
          >
            {cantidad <= 1 ? <Trash size={15} weight="bold" /> : <Minus size={15} weight="bold" />}
          </button>
          <span
            className={`num text-center font-semibold ${compacto ? 'w-6 text-sm' : 'w-8'}`}
            aria-live="polite"
          >
            {cantidad}
          </span>
          <button
            type="button"
            onClick={() => void poner(productoId, Math.min(cantidad + 1, 99))}
            aria-label="Uno más"
            className={`hover:bg-fill-2 grid place-items-center rounded-full ${compacto ? 'size-8' : 'size-9'}`}
          >
            <Plus size={15} weight="bold" />
          </button>
          {!compacto && <span className="text-ink-2 pr-3 pl-1 text-sm">en tu canasta</span>}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
