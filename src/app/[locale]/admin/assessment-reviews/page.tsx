import Link from 'next/link'
import { resolveLocale } from '@/lib/locale'
import { language } from '@/lib/assessments/copy'
import { ReviewForm } from '@/components/assessments/review-form'
import { FormattedDate } from '@/components/ui/formatted-date'
import { workspace, filters, type PageProps } from '@/lib/admin/workspace'
import { Unavailable, Pages } from '@/components/admin/workspace'
import { FilterSelect } from '@/components/admin/filter-select'
export default async function ReviewsPage({ params, searchParams }: PageProps) {
  const locale = resolveLocale((await params).locale),
    t = language(locale),
    root = '/' + locale + '/admin/assessment-reviews'
  const q = await searchParams,
    query = filters(q, ['status', 'q', 'path', 'module', 'assessment', 'id'])
  if (q.history === '1') query.status = 'all'
  const result = await workspace(locale, 'reviews', query)
  if (!result) return <Unavailable locale={locale} />
  const data = result.rows
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1>{t('Assessment Reviews', 'مراجعات التقييمات')}</h1>
      <form className="filters" key={JSON.stringify(query)}>
        {query.id && <input type="hidden" name="id" value={query.id} />}
        {Object.entries({
          path: t('Path', 'المسار'),
          module: t('Module', 'الوحدة'),
          assessment: t('Assessment', 'التقييم'),
          q: t('Student', 'الطالب'),
        }).map(([name, label]) => (
          <label key={name}>
            {label}
            <input name={name} defaultValue={query[name]} />
          </label>
        ))}
        <FilterSelect
          label={t('Review status', 'حالة المراجعة')}
          name="status"
          ar={locale === 'ar'}
          value={query.status}
          options={{
            pending: t('Pending', 'معلّقة'),
            graded: t('Completed', 'مكتملة'),
            all: t('All manual submissions', 'جميع التسليمات اليدوية'),
          }}
        />
        <button className="action">{t('Apply', 'تطبيق')}</button>
        <Link href={root} className="action">
          {t('Reset', 'مسح الفلاتر')}
        </Link>
      </form>
      {data?.length === 0 && (
        <p>{t('No manual submissions on this page.', 'لا توجد تسليمات يدوية في هذه الصفحة.')}</p>
      )}
      {data?.slice(0, 20).map((row) => (
        <article key={row.attempt_id + row.task_id} className="space-y-3 rounded-xl border bg-card p-4">
          <p className="break-words text-sm text-muted-foreground">
            {row.context.path[locale]} · {row.context.module[locale]} · {row.title[locale]}
          </p>
          <p className="tag">
            {t('Version', 'النسخة')} {row.version} · {row.total} {t('points', 'نقطة')} · {row.pending}{' '}
            {t('pending tasks', 'مهام معلّقة')}
          </p>
          <h2 className="whitespace-pre-wrap break-words font-semibold">{row.task.prompt[locale]}</h2>
          <p className="text-sm">
            <bdi>{row.student}</bdi> ·{' '}
            <FormattedDate
              value={row.submitted_at}
              locale={locale}
              fallback="—"
              dateStyle="medium"
              timeStyle="short"
            />{' '}
            · {row.state === 'pending' ? t('Pending review', 'قيد المراجعة') : t('Graded', 'تم التصحيح')}
          </p>
          <dl className="space-y-2 rounded-lg border bg-background p-3">
            <div>
              <dt className="font-semibold">{t('Student answer', 'إجابة الطالب')}</dt>
              <dd dir="auto" className="whitespace-pre-wrap break-words">
                {row.answer && typeof row.answer === 'object' && !Array.isArray(row.answer)
                  ? [
                      row.answer.status ? 'HTTP ' + row.answer.status + ' · ' + row.answer.input : '',
                      row.answer.notes,
                    ]
                      .filter(Boolean)
                      .join('\n')
                  : typeof row.answer === 'string'
                    ? row.answer
                    : '—'}
              </dd>
            </div>
            <div>
              <dt className="font-semibold">{t('Reference and rubric', 'المرجع ومعايير التصحيح')}</dt>
              <dd className="whitespace-pre-wrap break-words">{row.task.rubric[locale]}</dd>
            </div>
          </dl>
          <Link
            href={root + '/' + row.attempt_id}
            prefetch={false}
            className="text-sm font-semibold text-primary underline"
          >
            {t('Open attempt and review history', 'افتح المحاولة وسجل المراجعة')}
          </Link>
          <ReviewForm
            key={row.revision}
            attempt={row.attempt_id}
            task={row.task_id}
            revision={row.revision}
            max={row.max_points}
            score={row.points}
            initialFeedback={row.feedback ?? ''}
            locale={locale}
          />
        </article>
      ))}
      <Pages locale={locale} base={root} query={query} count={data.length} />
    </div>
  )
}
