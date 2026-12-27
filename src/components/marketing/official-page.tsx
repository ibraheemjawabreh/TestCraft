import { isPreview, pageUrls, siteOrigin, type PublicPage } from '@/lib/site-url'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { MarketingShell } from './marketing-shell'
import { siteConfig } from '@/config/site'
import type { Locale } from '@/i18n/config'

export type PageParams = { params: Promise<{ locale: string }> }
export function officialMetadata(locale: Locale, page: PublicPage, title: string, description: string): Metadata {
  const languages = pageUrls(page)
  const canonical = languages[locale]
  const absolute = title.includes(siteConfig.name) ? title : title + ' — ' + siteConfig.name
  const image = {
    url: siteOrigin() + '/testcraft-social.png', width: 1200, height: 630, type: 'image/png',
    alt: locale === 'ar' ? 'TestCraft — تعلّم اختبار البرمجيات وضمان الجودة' : 'TestCraft — Software Testing & Quality Assurance',
  }
  return {
    title: { absolute }, description, creator: siteConfig.creator.name,
    alternates: { canonical, languages },
    robots: { index: !isPreview, follow: !isPreview },
    openGraph: {
      title: absolute, description, siteName: siteConfig.name, type: 'website', url: canonical,
      locale: locale === 'ar' ? 'ar_PS' : 'en_US',
      alternateLocale: [locale === 'ar' ? 'en_US' : 'ar_PS'], images: [image],
    },
    twitter: { card: 'summary_large_image', title: absolute, description, images: [image] },
  }
}

export function OfficialPage({ locale, title, intro, children }: {
  locale: Locale; title: string; intro: string; children: ReactNode
}) {
  const ar = locale === 'ar'
  const Back = ar ? ArrowRight : ArrowLeft
  return <MarketingShell locale={locale} publicOnly>
    <div className="mx-auto max-w-5xl space-y-9 px-4 py-9 sm:px-6 sm:py-14">
      <Link href={'/' + locale} className="inline-flex min-h-8 items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <Back size={16} aria-hidden="true" />{ar ? 'العودة إلى الرئيسية' : 'Back to Home'}
      </Link>
      <header className="academy-hero space-y-4 rounded-2xl p-6 sm:p-10">
        <p className="font-heading text-sm font-bold text-primary">TestCraft</p>
        <h1 className="font-heading text-4xl font-bold leading-tight sm:text-5xl">{title}</h1>
        <p className="max-w-3xl text-base leading-8 text-muted-foreground sm:text-lg">{intro}</p>
      </header>
      {children}
    </div>
  </MarketingShell>
}
