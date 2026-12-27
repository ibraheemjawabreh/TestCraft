import { resolveLocale } from '@/lib/locale'
import type { Metadata } from 'next'

import { LegalPageLayout } from '@/components/legal/legal-page-layout'
import { officialMetadata } from '@/components/marketing/official-page'
import { legalContent } from '@/content/legal'
import { getDictionary } from '@/i18n/get-dictionary'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale: routeLocale } = await params
  const locale = resolveLocale(routeLocale)

  const dictionary = await getDictionary(locale)

  const { title, subtitle } = dictionary.legal.privacy
  return officialMetadata(locale, 'privacy', title, subtitle)
}

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale: routeLocale } = await params
  const locale = resolveLocale(routeLocale)

  const dictionary = await getDictionary(locale)

  return (
    <LegalPageLayout
      dictionary={dictionary}
      document={legalContent[locale].privacy}
      kind="privacy"
      locale={locale}
    />
  )
}
