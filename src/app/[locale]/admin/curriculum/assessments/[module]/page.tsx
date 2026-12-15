import Link from 'next/link'
import { z } from 'zod'
import { notFound } from 'next/navigation'
import { resolveLocale } from '@/lib/locale'
import { requireAdmin } from '@/lib/auth/require-admin'
import { assessmentCall, pageOffset, type Studio } from '@/lib/assessments/data'
import { assessmentError, language } from '@/lib/assessments/copy'
import { AssessmentStudio } from '@/components/assessments/studio'
import { History } from '@/components/assessments/summary'

export default async function AssessmentStudioPage({ params, searchParams }: {
  params: Promise<{ locale: string; module: string }>; searchParams: Promise<{ page?: string }>
}) {
  const { locale: raw, module } = await params
  const locale = resolveLocale(raw)
  const t = language(locale)
  const { user } = await requireAdmin(locale)
  if (!z.guid().safeParse(module).success) notFound()
  const root = '/' + locale + '/admin/curriculum'
  const offset = pageOffset((await searchParams).page)
  const { data, error } = await assessmentCall<Studio>(user.id, 'manage', module, { offset })
  if (error === 'not-found') notFound()
  return <div className="mx-auto max-w-5xl space-y-5">
    <Link href={root} className="text-sm text-primary underline">{t('Curriculum Manager', 'إدارة المحتوى التعليمي')}</Link>
    <header className="academy-page-heading space-y-2 rounded-xl p-5">
      <h1 className="font-heading text-3xl font-bold">{t('Assessment Studio', 'استوديو التقييمات')}</h1>
      {data && <p>{data.context.path[locale]} · {data.context.module[locale]}</p>}
    </header>
    {data ? <>
      {data.changed && <p role="status" className="rounded-lg border border-primary bg-accent p-3 font-semibold">
        {t('Assessment Needs Review. Lessons changed since publication.', 'التقييم يحتاج إلى مراجعة. تغيّرت الدروس منذ النشر.')}
      </p>}
      {data.version === null && data.withdrawal && <p role="status" className="rounded-lg border bg-accent p-3 text-sm">
        {t('Published version', 'النسخة المنشورة')} {data.withdrawal.version} {t('withdrawn', 'مسحوبة')}
        {' · '}{data.withdrawal.reason}
      </p>}
      <details className="rounded-xl border bg-card p-4">
        <summary className="cursor-pointer font-semibold">{t('Module coverage and learning objectives', 'تغطية الوحدة وأهداف التعلّم')}</summary>
        <ul className="mt-3 space-y-2 text-sm">{data.lessons.map(lesson => <li key={lesson.id}>
          <p className="font-medium">{lesson[locale]}</p>
          <ul className="list-inside list-disc text-muted-foreground">
            {(locale === 'ar' ? lesson.objectives_ar : lesson.objectives_en)?.map((objective, i) => <li key={i}>{objective}</li>)}
          </ul>
        </li>)}</ul>
      </details>
      <AssessmentStudio module={module} locale={locale} initial={data.draft} initialRevision={data.revision} initialVersion={data.version} coverage={data.coverage} />
      <section className="space-y-2 rounded-xl border bg-card p-4">
        <h2 className="font-heading text-lg font-semibold">{t('Assessment metrics', 'مؤشرات التقييم')}</h2>
        <p>{t('Submitted attempts', 'المحاولات المرسلة')}: {data.attempts}</p>
        <p>{t('Tasks in draft', 'المهام في المسودّة')}: {data.draft.tasks.length}</p>
        {!data.draft.tasks.length && <p className="text-muted-foreground">{t('Module coverage needs assessment tasks.', 'تغطية الوحدة تحتاج إلى مهام تقييم.')}</p>}
        <ul className="divide-y text-sm">{[...data.metrics].sort((a, b) => b.incorrect - a.incorrect).map(item => <li key={item.task_id} className="space-y-1 py-2">
          <p className="break-words font-medium">{data.draft.tasks.find(task => task.id === item.task_id)?.prompt[locale] ?? item.task_id}</p>
          <p>{item.attempts} {t('submissions', 'تسليمات')} · {item.incorrect} {t('below full credit', 'أقل من الدرجة الكاملة')} · {item.pending} {t('pending', 'قيد المراجعة')}</p>
        </li>)}</ul>
      </section>
      <History admin rows={data.history} locale={locale} href={root + '/assessments/' + module} offset={offset} />
    </> : <p role="status">{assessmentError(error, locale, 'admin')}</p>}
  </div>
}

