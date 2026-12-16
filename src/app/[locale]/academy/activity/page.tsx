import { redirect } from 'next/navigation'
import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'
export default async function ActivityPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale)
  await requireTester(locale)
  redirect('/' + locale + '/academy/progress')
}
