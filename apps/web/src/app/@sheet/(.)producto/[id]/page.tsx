import { notFound } from 'next/navigation'

import { ProductoDetalle } from '@/components/producto/detalle'
import { SheetRuta } from '@/components/producto/sheet-ruta'
import { api, ApiError } from '@/lib/api'

/** Ficha abierta desde la app (navegación del lado del cliente): se muestra como sheet. */
export default async function ProductoSheet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const producto = await api.producto(Number(id)).catch((e: unknown) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound()
    throw e
  })
  return (
    <SheetRuta label={producto.nombre}>
      <ProductoDetalle producto={producto} />
    </SheetRuta>
  )
}
