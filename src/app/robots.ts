import type { MetadataRoute } from 'next'
import { i18n } from '@/i18n/config'
import { isPreview, siteOrigin } from '@/lib/site-url'

export default function robots(): MetadataRoute.Robots {
  if (isPreview) return { rules: { userAgent: '*', disallow: '/' } }
  const privateRoutes = ['admin', 'academy', 'learning-paths', 'learn', 'profile', 'settings', 'feedback', 'website']
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/auth/', '/curriculum/', ...i18n.locales.flatMap(locale =>
        privateRoutes.map(route => '/' + locale + '/' + route))],
    },
    sitemap: siteOrigin() + '/sitemap.xml',
  }
}
