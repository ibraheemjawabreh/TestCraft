import Link from 'next/link'
import { z } from 'zod'
import { notFound } from 'next/navigation'
import { resolveLocale } from '@/lib/locale'
import { requireAdmin } from '@/lib/auth/require-admin'
import { assessmentCall, type Result } from '@/lib/assessments/data'
import { assessmentError, language } from '@/lib/assessments/copy'
import { ResultSummary } from '@/components/assessments/summary'
import { FormattedDate } from '@/components/ui/formatted-date'

export default async function AdminAssessmentResult({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params
  const locale = resolveLocale(raw)
  const t = language(locale)
  const { user } = await requireAdmin(locale)
  if (!z.uuid().safeParse(id).success) notFound()
  const { data, error } = await assessmentCall<Result>(user.id, 'admin_result', id)
  if (error === 'not-found') notFound()
  if (!data) return <p role="status">{assessmentError(error, locale, 'admin')}</p>
  return <div className="mx-auto max-w-4xl space-y-5">
    <Link href={'/' + locale + '/admin/assessment-reviews'} className="text-sm text-primary underline">{t('Assessment Reviews', 'مراجعات التقييمات')}</Link>
    <ResultSummary result={data} locale={locale} admin />
    {!!data.reviews.length && <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{t('Review history', 'سجل المراجعة')}</h2>
      <ul className="divide-y">{data.reviews.map(review => <li key={review.task_id + review.revision} className="space-y-1 py-2">
        <p>{data.sheet.tasks.find(task => task.id === review.task_id)?.prompt[locale]} · {review.points ?? t('Reopened', 'أُعيد فتحها')}</p>
        <FormattedDate value={review.reviewed_at} locale={locale} fallback="—" dateStyle="medium" timeStyle="short" />
        <p className="whitespace-pre-wrap break-words" dir="auto">{review.feedback}</p>
      </li>)}</ul>
    </section>}
  </div>
}

