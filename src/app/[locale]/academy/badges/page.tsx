import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'
import { readLearningSnapshot } from '@/lib/learning/data'
import { Achievements } from '@/components/learning/achievements'

export default async function AcademyBadgesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale)
  const [, { data }] = await Promise.all([requireTester(locale), readLearningSnapshot()])
  return data ? <div className="mx-auto max-w-6xl"><h1 className="mb-6 font-heading text-3xl font-bold">{locale === 'ar' ? 'إنجازاتي' : 'My Achievements'}</h1>
    <Achievements badges={data.achievements} locale={locale} /></div>
    : <p role="status">{locale === 'ar' ? 'تعذّر تحميل الإنجازات.' : 'Could not load achievements.'}</p>
}
