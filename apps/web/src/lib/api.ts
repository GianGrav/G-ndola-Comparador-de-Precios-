/**
 * Cliente de la API. Los tipos reflejan los esquemas Zod de apps/api (respuesta validada allá).
 * En el server usa API_URL; en el navegador, /api del mismo sitio (proxy a API_URL).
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
  /** Probable error de carga: se muestra marcado y no cuenta como "más barato". */
  dudoso: boolean
  referencia: number | null
}

export interface Alternativa {
  id: number
  nombre: string
  marca: string | null
  cantidad: number
  unidad: string
  precioTipico: number
  /** Precio típico por kilo o litro. */
  porUnidad: number
  cadenas: number
  /** Cuánto más barato por kilo o litro (0,18 = 18 %). */
  ahorro: number
}

export interface SucursalCercana {
  id: number
  nombre: string
  direccion: string | null
  localidad: string | null
  lat: number
  lng: number
  distanciaM: number
  cadena: Cadena
  total: number
  totalConPromos: number
  tiene: number[]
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

export interface Movimiento {
  id: number
  ean: string
  nombre: string
  marca: string | null
  cantidad: number | null
  unidad: string | null
  precioDesde: number
  variacion: number
  comercios: number
}

export type Periodo = '7' | '30'
/** 'super' (rubros de supermercado), 'todos' o el slug de un rubro. */
export type FiltroCategoria = string

export interface Categoria {
  slug: string
  nombre: string
  super: boolean
  productos: number
}

export type OrdenExplorar = 'cadenas' | 'precio' | 'unidad'

export interface Rubro extends Categoria {
  subcategorias: { slug: string; nombre: string; productos: number }[]
  marcas: { marca: string; productos: number }[]
}

export interface FiltrosExplorar {
  categoria: string
  subcategoria?: string | null
  marca?: string | null
  q?: string | null
  orden: OrdenExplorar
}

export interface Mercado {
  periodo: Periodo
  hoy: string
  base: string
  resumen: {
    precios: number
    productos: number
    sucursales: number
    cadenas: number
    subasHoy: number
    bajasHoy: number
    indice: number | null
    productosIndice: number
    pctSubieron: number | null
    pctBajaron: number | null
  }
  subieron: Movimiento[]
  bajaron: Movimiento[]
  cadenas: { cadena: Cadena; variacion: number; pctSubieron: number | null; productos: number }[]
}

export interface IndiceRubros {
  periodo: Periodo
  super: { variacion: number | null; productos: number }
  rubros: {
    slug: string
    nombre: string
    super: boolean
    variacion: number | null
    pctSubieron: number | null
    pctBajaron: number | null
    productos: number
  }[]
}

export interface SerieIpc {
  clave: string
  nombre: string
  meses: {
    mes: string
    indice: number
    variacionMensual: number | null
    variacionInteranual: number | null
  }[]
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
  // En el navegador, por el proxy /api de Next (ver next.config.ts).
  return process.env.NEXT_PUBLIC_API_URL ?? '/api'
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
  mercado: (periodo: Periodo = '7', categoria: FiltroCategoria = 'super', signal?: AbortSignal) =>
    get<Mercado>(`/mercado?periodo=${periodo}&categoria=${categoria}`, { ...DIARIO, signal }),
  categorias: () => get<{ items: Categoria[] }>('/categorias', DIARIO),
  indiceRubros: (periodo: Periodo = '7') =>
    get<IndiceRubros>(`/mercado/categorias?periodo=${periodo}`, DIARIO),
  ipc: (desde: string) =>
    get<{ series: SerieIpc[] }>(`/ipc?desde=${desde}&series=general,alimentos`, DIARIO),
  alternativas: (id: number, signal?: AbortSignal) =>
    get<{ items: Alternativa[] }>(`/productos/${id}/alternativas`, { ...DIARIO, signal }),
  /** En qué categorías aparece una búsqueda, de la coincidencia más fuerte a la más débil. */
  categoriasDe: (q: string, signal?: AbortSignal) =>
    get<{ items: { slug: string; nombre: string; productos: number }[] }>(
      `/productos/categorias?q=${encodeURIComponent(q)}`,
      { ...DIARIO, signal },
    ),
  rubro: (slug: string, subcategoria?: string | null, signal?: AbortSignal) =>
    get<Rubro>(
      `/categorias/${slug}${subcategoria ? `?subcategoria=${encodeURIComponent(subcategoria)}` : ''}`,
      { ...DIARIO, signal },
    ),
  explorar: (f: FiltrosExplorar, page = 1, signal?: AbortSignal) => {
    const qs = new URLSearchParams({ categoria: f.categoria, orden: f.orden, page: String(page) })
    if (f.subcategoria) qs.set('subcategoria', f.subcategoria)
    if (f.marca) qs.set('marca', f.marca)
    if (f.q && f.q.trim().length >= 2) qs.set('q', f.q.trim())
    return get<{ items: ProductoResumen[]; page: number; hayMas: boolean }>(`/productos?${qs}`, {
      ...DIARIO,
      signal,
    })
  },
}

// ---------- Canastas ----------

export interface ItemCanasta {
  productoId: number
  ean: string
  nombre: string
  marca: string | null
  cantidad: number
  presentacion: number | null
  unidad: string | null
  categoria: string | null
  precioTipico: number | null
  precioMin: number | null
  cadenas: number
  /** Precio hoy en cada cadena, del más barato al más caro. */
  precios: { cadenaId: number; precio: number }[]
}

export interface Canasta {
  id: string
  nombre: string
  fechaDatos: string | null
  items: ItemCanasta[]
  total: number
  sinPrecio: number
  porCadena: { cadena: Cadena; total: number; faltantes: number }[]
}

export interface EvolucionCanasta {
  desde: string
  hasta: string
  puntos: { fecha: string; total: number }[]
  incluidos: number
  items: number
  variacion: number | null
  dias: number
  ipc: {
    clave: string
    nombre: string
    mes: string
    variacionMensual: number | null
    equivalente: number | null
  }[]
  metodo: 'proporcional'
}

async function enviar<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) {
  const res = await fetch(`${base()}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new ApiError(res.status, `${res.status} en ${method} ${path}`)
  return (await res.json()) as T
}

export const canastaApi = {
  crear: (items: { productoId: number; cantidad: number }[] = []) =>
    enviar<Canasta>('POST', '/canastas', { items }),
  obtener: (id: string) => get<Canasta>(`/canastas/${id}`, { cache: 'no-store' }),
  ponerItem: (id: string, productoId: number, cantidad: number) =>
    enviar<Canasta>('POST', `/canastas/${id}/items`, { productoId, cantidad }),
  quitarItem: (id: string, productoId: number) =>
    enviar<Canasta>('DELETE', `/canastas/${id}/items/${productoId}`),
  renombrar: (id: string, nombre: string) =>
    enviar<Canasta>('PATCH', `/canastas/${id}`, { nombre }),
  alternativas: (id: string) =>
    get<{ items: { productoId: number; alternativa: Alternativa }[] }>(
      `/canastas/${id}/alternativas`,
      { cache: 'no-store' },
    ),
  cerca: (id: string, lat: number, lng: number, radio: number, signal?: AbortSignal) =>
    get<{ items: number; sucursales: SucursalCercana[] }>(
      `/canastas/${id}/cerca?lat=${lat}&lng=${lng}&radio=${radio}`,
      { cache: 'no-store', signal },
    ),
  vaciar: (id: string) => enviar<Canasta>('DELETE', `/canastas/${id}/items`),
  evolucion: (id: string, dias = 30) =>
    get<EvolucionCanasta>(`/canastas/${id}/evolucion?dias=${dias}`, { cache: 'no-store' }),
}
