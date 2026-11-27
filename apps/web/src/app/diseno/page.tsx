'use client'

import Link from 'next/link'
import { useState } from 'react'

import { PriceChart, type Punto } from '@/components/ui/price-chart'
import { Delta, Price } from '@/components/ui/price'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ThemeToggle } from '@/components/ui/theme'
import { formatoFechaLarga } from '@/lib/format'

/** Catálogo vivo del sistema de diseño: tokens y componentes en ambos temas. */

const COLORES = [
  ['canvas', 'Fondo'],
  ['ink', 'Texto'],
  ['ink-2', 'Texto secundario'],
  ['ink-3', 'Texto terciario'],
  ['accent', 'Acento (interacción)'],
  ['baja', 'Baja de precio'],
  ['sube', 'Suba de precio'],
] as const

function serieDemo(n: number, semilla: number): Punto[] {
  let v = 2400
  return Array.from({ length: n }, (_, i) => {
    v *= 1 + Math.sin(i * 0.7 + semilla) * 0.012 + 0.003
    const d = new Date(Date.UTC(2026, 10, 27 - (n - 1 - i)))
    return { fecha: d.toISOString().slice(0, 10), valor: Math.round(v) }
  })
}

export default function Diseno() {
  const [precio, setPrecio] = useState(84320)
  const [rango, setRango] = useState<'7' | '30' | '90' | '365'>('30')
  const [sheet, setSheet] = useState(false)
  const [scrub, setScrub] = useState<Punto | null>(null)
  const puntos = serieDemo(Number(rango) > 90 ? 120 : Number(rango), Number(rango))

  return (
    <main className="mx-auto max-w-4xl space-y-12 px-5 pt-8 pb-32">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-ink-2 text-sm font-medium">Sistema de diseño</p>
          <h1 className="font-display text-display font-semibold">Góndola</h1>
        </div>
        <ThemeToggle />
      </header>

      <div
        role="note"
        className="border-hairline bg-fill flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-sm"
      >
        <p className="text-ink-2">
          Catálogo de componentes con <strong className="text-ink">datos de ejemplo</strong>: nada
          de esta página consulta la API.
        </p>
        <Link href="/" className="text-accent font-semibold">
          Ir a la app con precios reales →
        </Link>
      </div>

      <Seccion titulo="Cifras">
        <div className="relative glass rounded-panel p-6 sm:p-8">
          <p className="text-ink-2 text-sm font-medium">Tu canasta hoy (ejemplo)</p>
          <Price value={precio} size="hero" className="mt-1" />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Delta value={0.042} label="este mes" variant="pill" />
            <Delta value={-0.013} label="vs. INDEC" />
            <Delta value={null} label="sin datos" />
          </div>
          <div className="mt-6 flex gap-2">
            <Boton onClick={() => setPrecio((p) => Math.round(p * (0.9 + Math.random() * 0.25)))}>
              Cambiar cifra
            </Boton>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline gap-6">
          <Price value={2650} size="lg" />
          <Price value={1499.9} size="md" />
          <Price value={359.5} size="sm" />
        </div>
      </Seccion>

      <Seccion titulo="Gráfico con scrub">
        <div className="relative glass rounded-panel p-6">
          <p className="text-ink-2 num h-5 text-sm">
            {scrub ? formatoFechaLarga(scrub.fecha) : 'Último precio'}
          </p>
          <Price value={(scrub ?? puntos.at(-1)!).valor} size="lg" />
          <div className="mt-4">
            <PriceChart puntos={puntos} onScrub={setScrub} />
          </div>
          <Segmented
            className="mt-3"
            label="Rango"
            value={rango}
            onChange={setRango}
            options={[
              { value: '7', label: '7D' },
              { value: '30', label: '30D' },
              { value: '90', label: '90D' },
              { value: '365', label: '1A' },
            ]}
          />
        </div>
      </Seccion>

      <Seccion titulo="Color">
        <p className="text-ink-2 mb-4 max-w-prose text-sm">
          Casi monocromo. El color aparece solo para datos (verde baja, rojo sube) y un único acento
          para la interacción.
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COLORES.map(([token, nombre]) => (
            <div key={token} className="relative glass rounded-card p-3">
              <div
                className="border-hairline h-14 rounded-control border"
                style={{ background: `var(--${token})` }}
              />
              <p className="mt-2 text-sm font-medium">{nombre}</p>
              <p className="text-ink-3 font-mono text-xs font-light">--{token}</p>
            </div>
          ))}
        </div>
      </Seccion>

      <Seccion titulo="Tipografía">
        <div className="space-y-3">
          <p className="font-display text-hero font-bold">$ 84.320</p>
          <p className="font-display text-display font-semibold">Títulos con tracking negativo</p>
          <p className="font-display text-title font-semibold">Título de sección</p>
          <p className="max-w-prose">
            Texto de lectura con el stack del sistema: SF Pro en Apple, Segoe UI Variable en
            Windows.
          </p>
          <p className="text-ink-3 font-mono text-sm font-light tracking-wider">
            EAN 7793704000911
          </p>
        </div>
      </Seccion>

      <Seccion titulo="Materiales">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="relative glass rounded-panel p-6">
            <p className="font-medium">Vidrio</p>
            <p className="text-ink-2 mt-1 text-sm">
              blur 32 px · saturate 180% · borde interno · grano
            </p>
          </div>
          <div className="relative glass glass-thick rounded-panel p-6">
            <p className="font-medium">Vidrio grueso</p>
            <p className="text-ink-2 mt-1 text-sm">
              Para sheets: más opaco, el texto se lee mejor.
            </p>
          </div>
        </div>
      </Seccion>

      <Seccion titulo="Controles">
        <div className="flex flex-wrap items-center gap-4">
          <Boton onClick={() => setSheet(true)}>Abrir sheet</Boton>
          <Segmented
            label="Demo"
            value={rango}
            onChange={setRango}
            options={[
              { value: '7', label: 'Lista' },
              { value: '30', label: 'Mapa' },
            ]}
          />
        </div>
        <div className="mt-6 max-w-sm space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </Seccion>

      {sheet && (
        <Sheet label="Ejemplo" onClose={() => setSheet(false)}>
          <div className="px-6 pt-2 pb-10">
            <h2 className="font-display text-title font-semibold">Sheet</h2>
            <p className="text-ink-2 mt-2 max-w-prose">
              Sube con un spring. Se cierra arrastrando la manija hacia abajo, con Escape o tocando
              afuera.
            </p>
            <div className="mt-6 space-y-3">
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="bg-fill h-12 rounded-card" />
              ))}
            </div>
          </div>
        </Sheet>
      )}
    </main>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-ink-3 mb-4 text-xs font-semibold tracking-[0.08em] uppercase">
        {titulo}
      </h2>
      {children}
    </section>
  )
}

function Boton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-accent text-accent-ink rounded-full px-4 py-2 text-sm font-semibold transition-transform active:scale-[0.97]"
    >
      {children}
    </button>
  )
}
