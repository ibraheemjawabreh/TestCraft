// Never derive canonical or recovery URLs from an incoming Host header.
export function siteOrigin(configured = process.env.NEXT_PUBLIC_SITE_URL, netlify = process.env.NETLIFY ? process.env.URL : undefined) {
  const fallback = process.env.NODE_ENV === 'production'
    ? 'https://testcraftt.netlify.app' : 'http://localhost:3000'
  for (const candidate of [configured, netlify]) {
    if (!candidate) continue
    try {
      const url = new URL(candidate)
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) continue
      if (local && process.env.NETLIFY) continue
      if (url.protocol === 'https:' || (local && url.protocol === 'http:')) return url.origin
    } catch {
      // Skip malformed optional configuration.
    }
  }
  return fallback
}

export const publicPages = ['', 'about', 'contact', 'privacy', 'terms'] as const
export type PublicPage = typeof publicPages[number]

export function pageUrls(page: PublicPage) {
  const origin = siteOrigin()
  const suffix = page ? '/' + page : ''
  const en = origin + '/en' + suffix
  return { en, ar: origin + '/ar' + suffix, 'x-default': en }
}

export const isPreview = ['branch-deploy', 'deploy-preview', 'dev'].includes(process.env.CONTEXT ?? '')
