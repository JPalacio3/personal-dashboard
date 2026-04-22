import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Optimización para Docker: standalone output genera una versión minimalista
  // Solo usamos standalone en Docker, no en Vercel
  output: process.env.VERCEL ? undefined : 'standalone',

  // Configuración de imágenes (si se usan external images)
  images: {
    remotePatterns: [],
    unoptimized: process.env.NODE_ENV === 'development',
  },

  // Transpile packages si es necesario (para monorepos o packages específicos)
  transpilePackages: [],

  // Configuración de headers de seguridad
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          }
        ]
      },
      {
        // CORS solo para /api/mobile/*. Apps nativas no envían Origin
        // significativo, así que `*` es seguro — la seguridad la provee
        // el JWT firmado con MOBILE_JWT_SALT.
        source: '/api/mobile/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Authorization, Content-Type, If-None-Match' },
          { key: 'Access-Control-Max-Age', value: '86400' }
        ]
      }
    ];
  },

  // Configuración experimental (Next.js 16)
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
};

export default nextConfig;
