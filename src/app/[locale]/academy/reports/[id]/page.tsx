import { notFound } from 'next/navigation'
import { z } from 'zod'
import { getDictionary } from '@/i18n/get-dictionary'
import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'
import { getTesterReport } from '@/lib/academy/reports'
import { ChallengeReportDetail } from '@/components/academy/challenges/challenge-report-detail'

export default async function LegacyReportPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: routeLocale, id } = await params
  const locale = resolveLocale(routeLocale)
  const { user } = await requireTester(locale)
  if (!z.guid().safeParse(id).success) notFound()
  const { data, error } = await getTesterReport(user.id, id)
  const dictionary = await getDictionary(locale)
  if (error) return <p role="status" className="p-6 text-muted-foreground">{dictionary.academy.failedToLoad}</p>
  if (!data) notFound()
  return <ChallengeReportDetail report={data} locale={locale} dictionary={dictionary} standalone
    back={'/' + locale + '/academy/reports'} />
}
