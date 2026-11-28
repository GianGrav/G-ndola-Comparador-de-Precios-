import { formatoPresentacion, marcaLegible } from '@/lib/format'

/**
 * Línea secundaria de un producto: la presentación como etiqueta (para distinguir el de 150 g
 * del de 800 g, que tienen el mismo nombre) y después la marca y lo que haga falta.
 */
export function LineaProducto({
  marca,
  cantidad,
  unidad,
  extra,
  className = '',
}: {
  marca: string | null
  cantidad: number | null
  unidad: string | null
  extra?: string | null
  className?: string
}) {
  const presentacion = formatoPresentacion(cantidad, unidad)
  const resto = [marcaLegible(marca), extra].filter(Boolean).join(' · ')
  return (
    <p className={`text-ink-3 meta flex min-w-0 items-center gap-1.5 ${className}`}>
      {presentacion && (
        <span className="bg-fill-2 text-ink shrink-0 rounded-[0.35rem] px-1.5 py-px">
          {presentacion}
        </span>
      )}
      <span className="truncate">{resto}</span>
    </p>
  )
}
