import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js'

const hydrationEntry = fileURLToPath(new URL('./src/lib/next/deferred-app-hydration.cjs', import.meta.url))
/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  // Strict mode catches potential issues during development
  reactStrictMode: true,
  // Useful for verification on machines with limited free disk space.
  webpack(config, { isServer, webpack }) {
    if (process.env.TESTCRAFT_NO_BUILD_CACHE === '1') config.cache = false
    if (!isServer) {
      // Next 15's App Router bootstrap imports this entry before the HTML may be complete.
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^\.\/app-index(?:\.js)?$/, resource => {
        if (/[\\/]next[\\/]dist[\\/]client$/.test(resource.context)) resource.request = hydrationEntry
      }))
    }
    return config
  },

  // Allow external images from Google Auth and Supabase Storage
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'gpqebvkpvdrcqvucbjgr.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },

  // Security HTTP response headers applied to every route
  async headers() {
    return [
      ...['/api/:path*', '/auth/:path*', '/curriculum/:path*',
        '/:locale(en|ar)/:area(admin|academy|learning-paths|learn|profile|settings|feedback|website|login|register|forgot-password|update-password)/:path*'
      ].map(source => ({ source, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] })),
      ...['schema', 'example'].map(file => ({
        source: `/curriculum/${file}.json`,
        headers: [
          { key: 'Content-Type', value: 'application/json; charset=utf-8' },
          { key: 'Content-Disposition', value: `attachment; filename="curriculum-${file}.json"` },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      })),
      {
        source: '/(.*)',
        headers: [
          // Prevent browsers from sniffing MIME types
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Prevent embedding in iframes (clickjacking protection)
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // Control referrer information
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // Restrict browser feature usage
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          { key: 'X-XSS-Protection', value: '0' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          {
            key: 'Content-Security-Policy',
            value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'",
          },
        ],
      },
      {
        source: '/api/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
    ]
  },
}

// Development and production webpack runtimes use different chunk layouts.
// Keep their output separate so a build cannot corrupt a running dev server.
export default function config(phase) {
  return {
    ...nextConfig,
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  }
}
