import Link from 'next/link'
import { z } from 'zod'
import { notFound } from 'next/navigation'
import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'
import { assessmentCall, type Result } from '@/lib/assessments/data'
import { assessmentError, language } from '@/lib/assessments/copy'
import { ResultSummary } from '@/components/assessments/summary'
import { createClient } from '@/lib/supabase/server'
import { getLocalizedContent } from '@/lib/i18n/content'

export default async function AssessmentResult({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params
  const locale = resolveLocale(raw)
  const root = '/' + locale + '/academy/assessments'
  const { user } = await requireTester(locale, root + '/results/' + id)
  if (!z.uuid().safeParse(id).success) notFound()
  const { data, error } = await assessmentCall<Result>(user.id, 'result', id)
  if (error === 'not-found') notFound()
  const t = language(locale)
  if (!data) return <p role="status">{assessmentError(error, locale)}</p>
  const db = await createClient()
  const { data: lessons } = data.module ? await db.from('lessons').select('id,title,title_en,title_ar')
    .eq('module_id', data.module).eq('is_published', true).is('archived_at', null).order('sort_order').limit(50) : { data: [] }
  return <div className="mx-auto max-w-3xl space-y-5">
    <nav className="flex flex-wrap gap-3 text-sm font-semibold text-primary">
      <Link href={root} prefetch={false} className="underline">{t('My Assessments', 'تقييماتي')}</Link>
      {data.module && <Link href={root + '/' + data.module} prefetch={false} className="underline">{t('Retry assessment', 'أعد التقييم')}</Link>}
    </nav>
    <ResultSummary result={data} locale={locale} />
    {!!lessons?.length && <section className="space-y-2 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{t('Review related lessons', 'راجع الدروس ذات الصلة')}</h2>
      <ul className="space-y-1 text-sm text-primary">{lessons.map(lesson => <li key={lesson.id}>
        <Link href={'/' + locale + '/academy/lessons/' + lesson.id} prefetch={false} className="underline">{getLocalizedContent(lesson, 'title', locale)}</Link>
      </li>)}</ul>
    </section>}
  </div>
}

