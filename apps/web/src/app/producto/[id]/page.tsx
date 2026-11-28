import { ArrowLeft } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { ProductoDetalle } from '@/components/producto/detalle'
import { api, ApiError } from '@/lib/api'
import { nombreLegible } from '@/lib/format'

type Props = { params: Promise<{ id: string }> }

async function cargar(id: string) {
  return api.producto(Number(id)).catch((e: unknown) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound()
    throw e
  })
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await cargar((await params).id)
  return { title: nombreLegible(p.nombre, p.marca) }
}

/** Ficha por URL directa (compartida, recargada): página completa en vez de sheet. */
export default async function ProductoPagina({ params }: Props) {
  const producto = await cargar((await params).id)
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6 pb-32 sm:pt-10">
      <Link
        href="/"
        className="text-ink-2 hover:text-ink mb-4 inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft size={16} weight="bold" /> Buscar otro producto
      </Link>
      <div className="relative glass glass-thick rounded-sheet pt-4">
        <ProductoDetalle producto={producto} />
      </div>
    </main>
  )
}
