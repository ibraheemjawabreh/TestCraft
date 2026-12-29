import type { MetadataRoute } from 'next'
import { i18n } from '@/i18n/config'
import { pageUrls, publicPages } from '@/lib/site-url'

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPages.flatMap(page => {
    const languages = pageUrls(page)
    return i18n.locales.map(locale => ({ url: languages[locale], alternates: { languages } }))
  })
}
