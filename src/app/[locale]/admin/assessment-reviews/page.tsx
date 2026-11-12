import Link from 'next/link'
import { resolveLocale } from '@/lib/locale'
import { requireAdmin } from '@/lib/auth/require-admin'
import { assessmentCall, pageOffset, type QueueRow } from '@/lib/assessments/data'
import { assessmentError, language } from '@/lib/assessments/copy'
import { Pagination } from '@/components/assessments/summary'
import { ReviewForm } from '@/components/assessments/review-form'
import { FormattedDate } from '@/components/ui/formatted-date'

export default async function ReviewsPage({ params, searchParams }: {
  params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string; history?: string }>
}) {
  const locale = resolveLocale((await params).locale)
  const filters = await searchParams
  const t = language(locale)
  const root = '/' + locale + '/admin/assessment-reviews'
  const { user } = await requireAdmin(locale)
  const all = filters.history === '1'
  const offset = pageOffset(filters.page)
  const { data, error } = await assessmentCall<QueueRow[]>(user.id, 'queue', null, { all, offset })
  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="academy-page-heading space-y-2 rounded-xl p-5">
      <h1 className="font-heading text-3xl font-bold">{t('Assessment Reviews', 'مراجعات التقييمات')}</h1>
      <p className="text-muted-foreground">{t('The active queue prioritizes the latest pending answer per student and task. History includes earlier reviews.', 'تعرض القائمة النشطة أحدث إجابة معلّقة لكل طالب ومهمة. ويضم السجل المراجعات السابقة.')}</p>
    </header>
    <nav className="flex flex-wrap gap-4 text-sm font-semibold text-primary">
      <Link className="underline" aria-current={!all ? 'page' : undefined} href={root}>{t('Active queue', 'القائمة النشطة')}</Link>
      <Link className="underline" aria-current={all ? 'page' : undefined} href={root + '?history=1'}>{t('All manual submissions', 'جميع التسليمات اليدوية')}</Link>
    </nav>
    {error && <p role="status">{assessmentError(error, locale, 'admin')}</p>}
    {data?.length === 0 && <p>{t('No manual submissions on this page.', 'لا توجد تسليمات يدوية في هذه الصفحة.')}</p>}
    {data?.slice(0, 20).map(row => <article key={row.attempt_id + row.task_id} className="space-y-3 rounded-xl border bg-card p-4">
      <p className="break-words text-sm text-muted-foreground">{row.context.path[locale]} · {row.context.module[locale]} · {row.title[locale]}</p>
      <h2 className="whitespace-pre-wrap break-words font-semibold">{row.task.prompt[locale]}</h2>
      <p className="text-sm"><bdi>{row.student}</bdi> · <FormattedDate value={row.submitted_at} locale={locale} fallback="—" dateStyle="medium" timeStyle="short" /> ·
        {' '}{row.state === 'pending' ? t('Pending review', 'قيد المراجعة') : t('Graded', 'تم التصحيح')}</p>
      <dl className="space-y-2 rounded-lg border bg-background p-3">
        <div><dt className="font-semibold">{t('Student answer', 'إجابة الطالب')}</dt><dd dir="auto" className="whitespace-pre-wrap break-words">
          {row.answer && typeof row.answer === 'object' && !Array.isArray(row.answer)
            ? [row.answer.status ? 'HTTP ' + row.answer.status + ' · ' + row.answer.input : '', row.answer.notes].filter(Boolean).join('\n')
            : typeof row.answer === 'string' ? row.answer : '—'}
        </dd></div>
        <div><dt className="font-semibold">{t('Reference and rubric', 'المرجع ومعايير التصحيح')}</dt>
          <dd className="whitespace-pre-wrap break-words">{row.task.rubric[locale]}</dd></div>
      </dl>
      <Link href={root + '/' + row.attempt_id} prefetch={false} className="text-sm font-semibold text-primary underline">{t('Open attempt and review history', 'افتح المحاولة وسجل المراجعة')}</Link>
      <ReviewForm key={row.revision} attempt={row.attempt_id} task={row.task_id} revision={row.revision} max={row.max_points}
        score={row.points} initialFeedback={row.feedback ?? ''} locale={locale} />
    </article>)}
    {data && <Pagination locale={locale} href={root + (all ? '?history=1' : '')} offset={offset} more={data.length > 20} />}
  </div>
}

