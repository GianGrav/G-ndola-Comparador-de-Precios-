import { CanastaDestacada, NavPrincipal } from '@/components/canasta/enlace'
import { Rubros } from '@/components/categorias/rubros'
import { Panorama } from '@/components/inicio/panorama'
import { Search } from '@/components/search'
import Link from 'next/link'

import { Cifra } from '@/components/ui/price'
import { ThemeToggle } from '@/components/ui/theme'
import { api } from '@/lib/api'
import { diasEntre, formatoCompacto, formatoFechaLarga, formatoPorcentaje } from '@/lib/format'

export default async function Home() {
  const [mercado, categorias, indice] = await Promise.all([
    api.mercado('7', 'super').catch(() => null),
    api
      .categorias()
      .then((r) => r.items)
      .catch(() => []),
    api.indiceRubros('7').catch(() => null),
  ])
  const r = mercado?.resumen
  const variacion = indice?.super.variacion ?? null

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 pt-6 pb-32 sm:px-8 sm:pt-10">
      <header className="flex items-center justify-between">
        <span className="font-display text-lg font-semibold">Góndola</span>
        <div className="flex items-center gap-2">
          <NavPrincipal />
          <ThemeToggle />
        </div>
      </header>

      {/* En desktop: el día del mercado a la izquierda y la canasta a la derecha. */}
      <div className="mt-[8vh] grid items-start gap-x-12 sm:mt-[10vh] lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside className="lg:col-start-2 lg:row-start-1 lg:mt-7">
          <CanastaDestacada />
        </aside>
        <section className="min-w-0 lg:col-start-1 lg:row-start-1">
          <p className="text-ink-2 num mb-2 text-sm font-medium">
            {mercado
              ? `Supermercados de AMBA · ${formatoFechaLarga(mercado.hoy)}`
              : 'Precios de supermercados de AMBA'}
          </p>

          {r ? (
            <>
              <h1 className="font-display text-ink-2 text-title font-semibold">
                Los precios del súper
              </h1>
              {/* Lo que le importa a quien compra: cuánto se movieron los precios, no cuántos. */}
              <p
                className={`font-display text-hero num mt-1 font-bold ${
                  (variacion ?? 0) > 0 ? 'text-sube' : (variacion ?? 0) < 0 ? 'text-baja' : ''
                }`}
              >
                {variacion == null ? '—' : formatoPorcentaje(variacion, 2)}
              </p>
              <p className="text-ink-2 num mt-2 text-[15px]">
                {variacion == null
                  ? 'Sin datos suficientes todavía'
                  : variacion > 0
                    ? 'subieron'
                    : variacion < 0
                      ? 'bajaron'
                      : 'quedaron igual'}{' '}
                en {diasEntre(mercado.base, mercado.hoy)} días, en promedio, entre{' '}
                {formatoCompacto(indice?.super.productos ?? r.productosIndice)} productos de
                supermercado.
              </p>
              <p className="num mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="text-ink-3">
                  Hoy cambiaron {formatoCompacto(r.subasHoy + r.bajasHoy)} precios:
                </span>
                <span className="text-sube font-semibold">
                  ▲ <Cifra value={r.subasHoy} /> subieron
                </span>
                <span className="text-baja font-semibold">
                  ▼ <Cifra value={r.bajasHoy} /> bajaron
                </span>
                <Link href="/datos" className="text-accent etiqueta text-[12px]">
                  Ver datos →
                </Link>
              </p>
            </>
          ) : (
            <h1 className="font-display text-display font-semibold text-balance">
              ¿Cuánto sale hoy?
            </h1>
          )}

          <div className="mt-8">
            <Search />
          </div>

          {r && (
            <p className="text-ink-3 num mt-4 px-1 text-sm leading-relaxed">
              Seguimos <strong className="text-ink-2">{formatoCompacto(r.precios)}</strong> precios
              de <strong className="text-ink-2">{formatoCompacto(r.productos)}</strong> productos en{' '}
              <strong className="text-ink-2">{formatoCompacto(r.sucursales)}</strong> sucursales de{' '}
              <strong className="text-ink-2">{r.cadenas}</strong> cadenas.
            </p>
          )}
        </section>
      </div>

      {categorias.length > 0 && <Rubros categorias={categorias} />}

      {mercado && <Panorama inicial={mercado} categorias={categorias} />}

      <footer className="text-ink-3 mt-auto pt-20 text-xs leading-relaxed">
        Datos oficiales del Sistema Electrónico de Publicidad de Precios Argentinos (SEPA),
        publicados por la Secretaría de Comercio en datos.gob.ar.
      </footer>
    </main>
  )
}
