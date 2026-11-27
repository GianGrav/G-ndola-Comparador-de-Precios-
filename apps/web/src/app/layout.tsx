import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'

import { Providers } from '@/components/providers'
import { Backdrop } from '@/components/ui/backdrop'
import { TabBar } from '@/components/ui/tab-bar'
import { ThemeScript } from '@/components/ui/theme-script'

import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Góndola', template: '%s · Góndola' },
  description: 'Precios de supermercados de AMBA, día a día, con datos oficiales de SEPA.',
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f1e6' },
    { media: '(prefers-color-scheme: dark)', color: '#1b1917' },
  ],
  viewportFit: 'cover',
}

export default function RootLayout({ children, sheet }: { children: ReactNode; sheet: ReactNode }) {
  return (
    // data-theme lo fija ThemeScript antes de hidratar.
    <html lang="es-AR" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <Providers>
          <Backdrop />
          {children}
          {sheet}
          <TabBar />
        </Providers>
      </body>
    </html>
  )
}
