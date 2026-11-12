import Link from 'next/link'
import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'
import { assessmentCall, type Overview } from '@/lib/assessments/data'
import { assessmentError, language } from '@/lib/assessments/copy'
import { scoreLabel } from '@/components/assessments/summary'

export default async function MyAssessments({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale)
  const t = language(locale)
  const root = '/' + locale + '/academy/assessments'
  const { user } = await requireTester(locale, root)
  const { data, error } = await assessmentCall<Overview[]>(user.id, 'overview')
  const groups = new Map<string, Overview[]>()
  for (const item of data ?? []) groups.set(item.path_id, [...(groups.get(item.path_id) ?? []), item])
  return <div className="mx-auto max-w-5xl space-y-6">
    <header className="academy-page-heading space-y-2 rounded-2xl p-5">
      <h1 className="font-heading text-3xl font-bold">{t('My Assessments', 'تقييماتي')}</h1>
      <p className="text-muted-foreground">{t('Practice module skills and review your submissions. Try as often as you like.', 'تدرّب على مهارات الوحدات وراجع تسليماتك. يمكنك إعادة المحاولة متى شئت.')}</p>
    </header>
    {error && <p role="status">{assessmentError(error, locale)}</p>}
    {!error && !groups.size && <p>{t('No published modules are available yet.', 'لا توجد وحدات منشورة بعد.')}</p>}
    {[...groups].map(([id, modules]) => <section className="space-y-3" key={id}>
      <h2 className="font-heading text-xl font-semibold">{modules[0].path[locale]}</h2>
      <div className="grid gap-3 sm:grid-cols-2">{modules.map(item => <article className="space-y-3 rounded-xl border bg-card p-4" key={item.module_id}>
        <h3 className="break-words font-semibold">{item.module[locale]}</h3>
        <p className="text-sm text-muted-foreground">{item.version ? t('Published version', 'النسخة المنشورة') + ' ' + item.version + ' · ' + item.tasks + ' ' + t('tasks', 'مهام') : t('Assessment not published', 'لم يُنشر التقييم')}{ 
          item.version && !item.available ? ' · ' + t('Module locked', 'الوحدة مغلقة') : ''
        }</p>
        {item.latest && <dl className="grid gap-1 text-sm">
          <div>{t('Latest', 'آخر نتيجة')}: {scoreLabel(item.latest, locale)}</div>
          <div>{t('Best final result', 'أفضل نتيجة نهائية')}: {item.best == null ? '—' : item.best + '%'}</div>
          <div>{t('Attempts', 'المحاولات')}: {item.attempts} · {t('Pending tasks', 'مهام قيد المراجعة')}: {item.pending}</div>
        </dl>}
        <div className="flex flex-wrap gap-3 text-sm font-semibold text-primary">
          {item.available && <Link className="underline" href={root + '/' + item.module_id} prefetch={false}>
            {item.attempts ? t('Retry or view history', 'أعد المحاولة أو راجع السجل') : t('Start assessment', 'ابدأ التقييم')}
          </Link>}
          {item.latest && <Link className="underline" href={root + '/results/' + item.latest.id} prefetch={false}>{t('View result', 'عرض النتيجة')}</Link>}
        </div>
      </article>)}</div>
    </section>)}
  </div>
}

