import { redirect } from 'next/navigation'
import { z } from 'zod'
import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'

export default async function LegacyChallenge({ params, searchParams }: {
  params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ report?: string }>
}) {
  const locale = resolveLocale((await params).locale)
  await requireTester(locale)
  const report = z.guid().safeParse((await searchParams).report)
  redirect('/' + locale + '/academy/reports' + (report.success ? '/' + report.data : ''))
}
