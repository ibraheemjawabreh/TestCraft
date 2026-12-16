import { getDisplayName } from '@/lib/auth/account-identity'
import { requireTester } from '@/lib/auth/require-tester'
import { resolveLocale } from '@/lib/locale'
import { readLearningSnapshot } from '@/lib/learning/data'
import { LearningDashboard } from '@/components/learning/learning-dashboard'
export const metadata = { robots: { index: false, follow: false } }

export default async function StudentHome({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale)
  const [{ user, profile }, { data }] = await Promise.all([
    requireTester(locale, '/' + locale + '/academy/home'), readLearningSnapshot(),
  ])
  return data ? <LearningDashboard snapshot={data} locale={locale} name={getDisplayName(user, profile.username, locale)} compact />
    : <p role="status">{locale === 'ar' ? 'تعذّر تحميل تقدّمك. حاول مجددًا.' : 'Could not load learning progress. Please try again.'}</p>
}
