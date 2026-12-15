import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'
import { assessmentCall, type Overview } from '@/lib/assessments/data'
import { assessmentError, language } from '@/lib/assessments/copy'
import { ModuleAssessmentCard } from '@/components/assessments/module-assessment-card'

export default async function AssessmentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale)
  const { user } = await requireTester(locale)
  const { data, error } = await assessmentCall<Overview[]>(user.id, 'overview')
  const t = language(locale)
  const groups = new Map<string, Overview[]>()
  for (const item of data ?? []) groups.set(item.path_id, [...(groups.get(item.path_id) ?? []), item])
  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="academy-page-heading space-y-2 rounded-xl p-5"><h1 className="font-heading text-3xl font-bold">{t('My Assessments', 'تقييماتي')}</h1>
      <p>{t('Complete the lessons in each module to start its assessment. Attempts remain unlimited.', 'أكمل دروس كل وحدة لبدء تقييمها. المحاولات غير محدودة.')}</p></header>
    {error && <p role="status">{assessmentError(error, locale)}</p>}
    {[...groups].map(([id, items]) => <section className="space-y-3" key={id}>
      <h2 className="font-heading text-xl font-semibold">{items[0].path[locale]}</h2>
      <div className="grid gap-3 md:grid-cols-2">{items.map(item => <ModuleAssessmentCard key={item.module_id} assessment={item} locale={locale} />)}</div>
    </section>)}
    {!error && !groups.size && <p>{t('No published modules are available yet.', 'لا توجد وحدات منشورة بعد.')}</p>}
  </div>
}
