import type { NextConfig } from 'next'

const config: NextConfig = {
  reactStrictMode: true,
  // Las páginas de categoría antes vivían en /rubro: que los enlaces viejos sigan andando.
  async redirects() {
    return [{ source: '/rubro/:slug', destination: '/categoria/:slug', permanent: true }]
  },
  experimental: {
    optimizePackageImports: ['@phosphor-icons/react'],
  },
}

export default config
