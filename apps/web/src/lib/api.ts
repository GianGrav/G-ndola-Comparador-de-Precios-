/**
 * Cliente de la API. Los tipos reflejan los esquemas Zod de apps/api (respuesta validada allá).
 * En el server usa API_URL (red interna); en el navegador, NEXT_PUBLIC_API_URL.
 */

export interface Cadena {
  id: number
  nombre: string
  slug: string
  logoUrl: string | null
}

export interface ProductoResumen {
  id: number
  ean: string
  nombre: string
  marca: string | null
  cantidad: number | null
  unidad: string | null
  precioDesde: number | null
  cadenas: number
}

export interface PrecioCadena {
  cadena: Cadena
  min: number
  max: number
  mediana: number
  minConPromo: number
  sucursales: number
}

export interface Producto extends Omit<ProductoResumen, 'precioDesde' | 'cadenas'> {
  imagenUrl: string | null
  fechaDatos: string | null
  precios: PrecioCadena[]
  variacion: { d7: number | null; d30: number | null; d90: number | null }
}

export interface PuntoHistorial {
  fecha: string
  min: number
  max: number
  mediana: number
  sucursales: number
}

export interface Historial {
  productoId: number
  desde: string
  hasta: string
  series: { cadena: Cadena; puntos: PuntoHistorial[] }[]
}

export interface Health {
  status: 'ok' | 'degradado'
  ultimaIngestaOk: string | null
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

function base() {
  if (typeof window === 'undefined') {
    return process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'
  }
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'
}

async function get<T>(path: string, init?: RequestInit & { next?: { revalidate?: number } }) {
  const res = await fetch(`${base()}${path}`, init)
  if (!res.ok) throw new ApiError(res.status, `${res.status} en ${path}`)
  return (await res.json()) as T
}

// Los datos cambian una vez por día: cachear del lado del server es seguro.
const DIARIO = { next: { revalidate: 600 } }

export const api = {
  buscar: (q: string, signal?: AbortSignal) =>
    get<{ items: ProductoResumen[]; page: number; hayMas: boolean }>(
      `/productos?q=${encodeURIComponent(q)}`,
      { signal },
    ),
  producto: (id: number) => get<Producto>(`/productos/${id}`, DIARIO),
  historial: (id: number, desde?: string, signal?: AbortSignal) =>
    get<Historial>(`/productos/${id}/historial${desde ? `?desde=${desde}` : ''}`, {
      ...DIARIO,
      signal,
    }),
  health: () => get<Health>('/health', DIARIO),
}
