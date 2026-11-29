import type { NextConfig } from 'next'

const config: NextConfig = {
  reactStrictMode: true,
  // Las páginas de categoría antes vivían en /rubro: que los enlaces viejos sigan andando.
  // El navegador habla con la API a través de /api del mismo dominio: sin CORS y sin exponer
  // la dirección real. En el server (componentes de servidor) se usa API_URL directo.
  async rewrites() {
    const api = process.env.API_URL ?? 'http://localhost:3001'
    return [{ source: '/api/:path*', destination: `${api}/:path*` }]
  },
  async redirects() {
    return [{ source: '/rubro/:slug', destination: '/categoria/:slug', permanent: true }]
  },
  experimental: {
    optimizePackageImports: ['@phosphor-icons/react'],
  },
}

export default config
