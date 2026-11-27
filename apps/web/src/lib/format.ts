const pesos = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })
const pesosConCentavos = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const porcentaje = new Intl.NumberFormat('es-AR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
})
const fechaCorta = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const fechaLarga = new Intl.DateTimeFormat('es-AR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/** Separa entero y centavos para poder darles distinto peso visual. */
export function partesPrecio(valor: number): { entero: string; centavos: string | null } {
  const redondeado = Math.round(valor * 100) / 100
  const entero = pesos.format(Math.trunc(redondeado))
  const cent = Math.round((redondeado % 1) * 100)
  return { entero, centavos: cent === 0 ? null : String(cent).padStart(2, '0') }
}

export const formatoPrecio = (v: number) =>
  `$ ${Number.isInteger(Math.round(v * 100) / 100) ? pesos.format(v) : pesosConCentavos.format(v)}`

const porcentaje2 = new Intl.NumberFormat('es-AR', {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
})
export const formatoPorcentaje = (v: number, decimales: 1 | 2 = 1) =>
  (decimales === 2 ? porcentaje2 : porcentaje).format(v).replace(/\s/g, ' ')

const desdeIso = (iso: string) => new Date(`${iso}T00:00:00Z`)
export const formatoFechaCorta = (iso: string) => fechaCorta.format(desdeIso(iso)).replace('.', '')
export const formatoFechaLarga = (iso: string) => fechaLarga.format(desdeIso(iso))

const UNIDADES: Record<string, string> = { g: 'g', ml: 'ml', un: 'u', m: 'm', m2: 'm²' }

/** "500 g", "1 kg", "1,5 L", "12 u". */
export function formatoPresentacion(cantidad: number | null, unidad: string | null): string | null {
  if (cantidad == null || unidad == null) return null
  const n = (x: number) => x.toLocaleString('es-AR', { maximumFractionDigits: 2 })
  if (unidad === 'g' && cantidad >= 1000) return `${n(cantidad / 1000)} kg`
  if (unidad === 'ml' && cantidad >= 1000) return `${n(cantidad / 1000)} L`
  return `${n(cantidad)} ${UNIDADES[unidad] ?? unidad}`
}

/** Precio por kg / L / unidad, para comparar presentaciones distintas. */
export function precioPorUnidad(
  precio: number,
  cantidad: number | null,
  unidad: string | null,
): string | null {
  if (!cantidad || !unidad) return null
  if (unidad === 'g') return `${formatoPrecio((precio / cantidad) * 1000)}/kg`
  if (unidad === 'ml') return `${formatoPrecio((precio / cantidad) * 1000)}/L`
  if (unidad === 'un' && cantidad > 1) return `${formatoPrecio(precio / cantidad)}/u`
  return null
}

/**
 * Los nombres de SEPA vienen en mayúsculas y con abreviaturas ("YERBA MATE  PLAYADITO PAQ 500
 * GRM"). Pasamos a oración y sacamos la presentación del final, que mostramos aparte.
 */
export function nombreLegible(nombre: string): string {
  const limpio = nombre
    .replace(/\s+/g, ' ')
    // Sufijo de Changomas: "BSA-3000-gr.", "LAT-473-cc."
    .replace(/\s*\b[A-Z]{2,4}-\d+([.,]\d+)?-[a-z]{1,3}\.?/gi, '')
    .replace(/\s*\.(\s*\.)+\s*$/, '') // ". . ." al final
    .replace(/\b(PAQ|BOT|CJA|SAQ|EST|PCK|BSA|LAT|DOY|FCO|POT|SOB|POU|TTB|PET)\b\.?/gi, '')
    .replace(
      /\b(X\s*)?\d+([.,]\d+)?\s*(GRM|GRS|GR|KGM|KG|KGR|ML|CC|CMQ|LT|LTR|L|UNI|UN|U)\b\.?/gi,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim()
  const base = limpio || nombre.trim()
  // "alim perro SABROSITOS cach": si la mayoría de las letras está en mayúscula, o hay palabras
  // largas en mayúsculas mezcladas, se pasa todo a oración.
  const letras = base.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '')
  const mayus = letras.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length
  const gritado = /\b[A-ZÁÉÍÓÚÑ]{4,}\b/.test(base)
  if (letras.length > 0 && mayus / letras.length < 0.6 && !gritado) return base
  const minus = base.toLowerCase()
  return minus.charAt(0).toUpperCase() + minus.slice(1)
}

/** "LA SERENISIMA" → "La Serenisima". Las siglas sin vocales (YPF, BGH) quedan en mayúsculas. */
export function marcaLegible(marca: string | null): string | null {
  if (!marca) return null
  // Algunos comercios mandan la ñ en minúscula dentro de una marca en mayúsculas ("TRES NIñAS").
  const normal = marca.replace(/ñ/g, 'Ñ')
  if (normal !== normal.toUpperCase()) return marca
  return normal
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((p) =>
      p.length <= 4 && !/[aeiouáéíóú]/.test(p)
        ? p.toUpperCase()
        : p.charAt(0).toUpperCase() + p.slice(1),
    )
    .join('')
}

const CADENAS_CORTAS: Record<string, string> = {
  'coto-cicsa': 'Coto',
  'supermercados-dia': 'DIA',
  'cooperativa-obrera-limitada-de-consumo-y-vivienda': 'Cooperativa Obrera',
  'la-agricola-regional-cooperativa-limitada': 'La Agrícola Regional',
  'deheza-s-a-i-c-f-e-i': 'Deheza',
  'hipermercado-carrefour': 'Carrefour Hiper',
  express: 'Carrefour Express',
  market: 'Carrefour Market',
  maxi: 'Carrefour Maxi',
  'la-anonima': 'La Anónima',
  farmacity: 'Farmacity',
  simplicity: 'Simplicity',
  'axion-energy': 'Axion',
  'estacion-lima-s-a': 'Estación Lima',
}

/** Nombre para mostrar: los de SEPA son razones sociales o vienen en mayúsculas. */
export function nombreCadena(c: { nombre: string; slug: string }): string {
  const conocido = CADENAS_CORTAS[c.slug] ?? CADENAS_CORTAS[c.slug.replace(/-\d+$/, '')]
  if (conocido) return conocido
  return marcaLegible(c.nombre.replace(/^supermercados?\s+/i, '').trim()) ?? c.nombre
}

const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })
const enteros = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })
/** 7884713 → "7,9 M"; 1785 → "1785" queda "1.785". */
export const formatoCompacto = (n: number) =>
  n >= 100_000 ? compacto.format(n).replace(/\s/g, ' ') : enteros.format(n)

/** Días entre dos fechas ISO. */
export const diasEntre = (desde: string, hasta: string) =>
  Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000)
