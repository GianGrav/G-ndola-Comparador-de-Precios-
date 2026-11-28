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
  // Redondeado: los centavos en un precio por kilo no aportan y ensucian.
  if (unidad === 'g') return `${formatoPrecio(Math.round((precio / cantidad) * 1000))}/kg`
  if (unidad === 'ml') return `${formatoPrecio(Math.round((precio / cantidad) * 1000))}/L`
  if (unidad === 'un' && cantidad > 1) return `${formatoPrecio(Math.round(precio / cantidad))}/u`
  return null
}

/** Abreviaturas frecuentes de SEPA → palabra completa (sobre texto en minúsculas). */
const ABREVIATURAS: [RegExp, string][] = [
  [/\blv\b/g, 'larga vida'],
  [/\bdesc\b\.?/g, 'descremada'],
  [/\bdescr\b\.?/g, 'descremada'],
  // Solo al principio de una palabra: "a/c/d/b9" son vitaminas, no "a con de b9".
  [/(^|[\s.,])c\/\s*/g, '$1con '],
  [/(^|[\s.,])s\/\s*/g, '$1sin '],
  [/(^|[\s.,])d\/\s*/g, '$1de '],
  [/(^|[\s.,])p\/\s*/g, '$1para '],
  [/\bvit\b\.?/g, 'vitaminas'],
  [/\bsab\b\.?/g, 'sabor'],
  [/\bdulc\b\.?/g, 'dulce'],
  [/\balim\b\.?/g, 'alimento'],
  [/\bperr\b\.?/g, 'perro'],
  [/\bgall\b\.?/g, 'galletitas'],
  [/\bshamp\b\.?/g, 'shampoo'],
  [/\bacond\b\.?/g, 'acondicionador'],
  [/\bdesod\b\.?/g, 'desodorante'],
  [/\binf\b\.?/g, 'infantil'],
  [/\bchoc\b\.?/g, 'chocolate'],
  [/\bfrut\b\.?/g, 'frutilla'],
  [/\bvain\b\.?/g, 'vainilla'],
]

/** Palabras que se escriben con tilde y SEPA suele mandar sin ella. */
const TILDES: Record<string, string> = {
  azucar: 'azúcar',
  cafe: 'café',
  te: 'té',
  limon: 'limón',
  jamon: 'jamón',
  algodon: 'algodón',
  jabon: 'jabón',
  melon: 'melón',
  salmon: 'salmón',
  atun: 'atún',
  pure: 'puré',
  mani: 'maní',
  serenisima: 'Serenísima',
  anonima: 'Anónima',
  liquido: 'líquido',
  clasico: 'clásico',
  clasica: 'clásica',
  higienico: 'higiénico',
  organico: 'orgánico',
  rapido: 'rápido',
  pequeno: 'pequeño',
  nino: 'niño',
  tia: 'tía',
  ninos: 'niños',
}

/** Siglas que van en mayúsculas aunque el resto se pase a oración. */
const SIGLAS = new Set([
  'tacc',
  'uat',
  'uht',
  'xl',
  'xxl',
  'xxxl',
  'fps',
  'led',
  'tv',
  'usb',
  'pet',
])

/**
 * Los nombres de SEPA vienen en mayúsculas y con abreviaturas ("LECHE ENTERA LA SERENISIMA LV
 * VIT A/C/D"). Los pasamos a oración ("Leche entera La Serenísima larga vida vitaminas A/C/D"):
 * - la presentación (500 GRM, PAQ, BOT) se saca: se muestra aparte;
 * - la marca, si se conoce, vuelve con sus mayúsculas;
 * - se expanden abreviaturas, se ponen tildes frecuentes y se respetan siglas.
 */
export function nombreLegible(nombre: string, marca?: string | null): string {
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

  let texto = base.replace(/ñ/g, 'Ñ').toLowerCase()
  for (const [patron, reemplazo] of ABREVIATURAS) texto = texto.replace(patron, reemplazo)

  // 1) La marca vuelve con sus mayúsculas ("playadito" → "Playadito"), comparando sin tildes.
  const marcaTitulo = marcaATitulo(marca ?? null)
  if (marcaTitulo && marcaTitulo.length > 1) {
    const plano = sinTildes(texto)
    const buscado = sinTildes(marcaTitulo.toLowerCase())
    const i = plano.search(new RegExp(`(^|\\s)${escaparRegex(buscado)}(?=[\\s,.;]|$)`))
    if (i >= 0) {
      const inicio = plano[i] === ' ' ? i + 1 : i
      texto = texto.slice(0, inicio) + marcaTitulo + texto.slice(inicio + buscado.length)
    }
  }

  // 2) Tildes frecuentes y siglas, palabra por palabra, respetando la mayúscula inicial.
  texto = texto
    .split(/(\s+)/)
    .map(arreglarPalabra)
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/\s+[.,;]\s+/g, ' ') // puntos o comas sueltos entre palabras
    .replace(/[\s,;.]+$/, '') // la presentación se fue y dejó una coma colgando
    .trim()
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function arreglarPalabra(palabra: string): string {
  const solo = palabra.replace(/[.,]$/, '')
  const minus = solo.toLowerCase()
  const conTilde = TILDES[minus]
  if (conTilde) {
    const empiezaMayus = solo.charAt(0) !== solo.charAt(0).toLowerCase()
    const final = empiezaMayus ? conTilde.charAt(0).toUpperCase() + conTilde.slice(1) : conTilde
    return palabra.replace(solo, final)
  }
  if (SIGLAS.has(minus)) return palabra.toUpperCase()
  // Vitaminas y fórmulas tipo "a/c/d/b9" en mayúsculas.
  if (/^[a-z]\d*(\/[a-z]\d*)+$/.test(minus)) return palabra.toUpperCase()
  // Modelos y capacidades con letras y números: "a27", "5g", "256gb".
  if (/^[a-z]*\d+[a-z]*$/.test(minus) && /[a-z]/.test(minus)) return palabra.toUpperCase()
  return palabra
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
const escaparRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Marca en formato título, sin tildes agregadas (para buscarla dentro del nombre). */
function marcaATitulo(marca: string | null): string | null {
  if (!marca) return null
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

/** "LA SERENISIMA" → "La Serenisima". Las siglas sin vocales (YPF, BGH) quedan en mayúsculas. */
export function marcaLegible(marca: string | null): string | null {
  // Algunos comercios mandan la ñ en minúscula dentro de una marca en mayúsculas ("TRES NIñAS").
  const titulo = marcaATitulo(marca)
  return titulo ? titulo.split(/(\s+)/).map(arreglarPalabra).join('') : null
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
