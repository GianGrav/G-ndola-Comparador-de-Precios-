/**
 * Esquema de Drizzle para tipar las consultas. NO genera migraciones: la fuente de verdad es
 * db/migrations/*.sql (aplicadas por `gondola-ingest migrar`). Si cambia una migración, hay que
 * reflejarlo acá.
 */
import {
  bigserial,
  date,
  doublePrecision,
  integer,
  jsonb,
  numeric,
  pgMaterializedView,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

export const cadenas = pgTable('cadenas', {
  id: serial('id').primaryKey(),
  idComercio: integer('id_comercio').notNull(),
  idBandera: integer('id_bandera').notNull(),
  nombre: text('nombre').notNull(),
  slug: text('slug').notNull(),
  logoUrl: text('logo_url'),
})

export const sucursales = pgTable('sucursales', {
  id: serial('id').primaryKey(),
  cadenaId: integer('cadena_id').notNull(),
  idSucursal: text('id_sucursal').notNull(),
  nombre: text('nombre').notNull(),
  tipo: text('tipo'),
  direccion: text('direccion'),
  barrio: text('barrio'),
  localidad: text('localidad'),
  provincia: text('provincia'),
  codigoPostal: text('codigo_postal'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  ultimaFecha: date('ultima_fecha'),
})

export const productos = pgTable('productos', {
  id: serial('id').primaryKey(),
  ean: text('ean').notNull(),
  nombre: text('nombre').notNull(),
  marca: text('marca'),
  cantidad: numeric('cantidad', { mode: 'number' }),
  unidad: text('unidad'),
  categoria: text('categoria'),
  subcategoria: text('subcategoria'),
  imagenUrl: text('imagen_url'),
})

export const precioActual = pgTable('precio_actual', {
  productoId: integer('producto_id').notNull(),
  sucursalId: integer('sucursal_id').notNull(),
  desde: date('desde').notNull(),
  precioLista: numeric('precio_lista', { mode: 'number' }).notNull(),
  precioPromo1: numeric('precio_promo1', { mode: 'number' }),
  promo1Desc: text('promo1_desc'),
  precioPromo2: numeric('precio_promo2', { mode: 'number' }),
  promo2Desc: text('promo2_desc'),
})

export const precioCadenaActual = pgMaterializedView('precio_cadena_actual', {
  productoId: integer('producto_id').notNull(),
  cadenaId: integer('cadena_id').notNull(),
  precioMin: numeric('precio_min', { mode: 'number' }).notNull(),
  precioMax: numeric('precio_max', { mode: 'number' }).notNull(),
  precioMediana: numeric('precio_mediana', { mode: 'number' }).notNull(),
  precioMinPromo: numeric('precio_min_promo', { mode: 'number' }).notNull(),
  sucursales: integer('sucursales').notNull(),
}).existing()

export const ingestRuns = pgTable('ingest_runs', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  fuente: text('fuente').notNull(),
  fecha: date('fecha'),
  zona: text('zona'),
  estado: text('estado').notNull(),
  iniciadoAt: timestamp('iniciado_at', { withTimezone: true }).notNull(),
  terminadoAt: timestamp('terminado_at', { withTimezone: true }),
  duracionMs: integer('duracion_ms'),
  filas: integer('filas'),
  filasCambios: integer('filas_cambios'),
  detalle: jsonb('detalle'),
  error: text('error'),
})

export const canastas = pgTable('canastas', {
  id: uuid('id').primaryKey().defaultRandom(),
  usuarioId: uuid('usuario_id'),
  nombre: text('nombre').notNull().default('Mi canasta'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const canastaItems = pgTable(
  'canasta_items',
  {
    canastaId: uuid('canasta_id').notNull(),
    productoId: integer('producto_id').notNull(),
    cantidad: numeric('cantidad', { mode: 'number' }).notNull(),
    agregadoAt: timestamp('agregado_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.canastaId, t.productoId] })],
)
