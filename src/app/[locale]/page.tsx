import { resolveLocale } from '@/lib/locale'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { MarketingHomepage } from '@/components/marketing/marketing-homepage'
import { marketingCopy } from '@/components/marketing/copy'
import { getViewerProfile } from '@/lib/auth/viewer'
import { studentHomePath } from '@/lib/auth/learning-redirect'

interface HomePageProps {
  params: Promise<{
    locale: string
  }>
}

export async function generateMetadata({
  params,
}: HomePageProps): Promise<Metadata> {
  const { locale: routeLocale } = await params
  const locale = resolveLocale(routeLocale)

  const t = marketingCopy(locale)

  return {
    title: t.heroTag,
    description: t.heroBody,
  }
}

export default async function HomePage({ params }: HomePageProps) {
  const { locale: routeLocale } = await params
  const locale = resolveLocale(routeLocale)
  const viewer = await getViewerProfile()

  if (viewer?.profile?.role === 'admin') redirect(`/${locale}/admin`)
  if (viewer?.profile?.role === 'tester') redirect(studentHomePath(locale))

  return <MarketingHomepage locale={locale} />
}
