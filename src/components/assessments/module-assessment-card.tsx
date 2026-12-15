import Link from 'next/link'
import { ClipboardCheck, LockKeyhole } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import type { Overview } from '@/lib/assessments/data'
import { scoreLabel } from './summary'

export type AssessmentStatus = Pick<Overview, 'module_id' | 'version' | 'title' | 'tasks' | 'available' | 'latest' | 'attempts' | 'pending' | 'best'> & {
  max_points: number; total_lessons: number; completed_lessons: number; remaining_lessons: number; module?: Overview['module']
}
export function ModuleAssessmentCard({ assessment: a, locale }: { assessment: AssessmentStatus; locale: Locale }) {
  const ar = locale === 'ar'
  const t = (en: string, arabic: string) => ar ? arabic : en
  const root = '/' + locale + '/academy/assessments'
  return <section data-assessment-module={a.module_id} className="space-y-3 rounded-xl border bg-card p-4">
    <div className="flex items-start gap-3">
      {a.version && !a.available ? <LockKeyhole className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        : <ClipboardCheck className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />}
      <div className="min-w-0">
        {a.module && <p className="mb-1 text-xs font-semibold text-muted-foreground">{a.module[locale]}</p>}
        <h3 className="break-words font-semibold">{a.title?.[locale] || t('Module Assessment', 'تقييم الوحدة')}</h3>
        <p className="text-sm text-muted-foreground">{a.version
          ? t('Published version ', 'النسخة المنشورة ') + a.version + ' · ' + a.tasks + t(' tasks', ' مهام') + ' · ' + a.max_points + t(' points', ' نقطة')
          : t('Assessment not published', 'لم يُنشر التقييم')}</p>
      </div>
    </div>
    {a.version !== null && <>
      <p className="text-sm">{a.completed_lessons}/{a.total_lessons} {t('required lessons completed', 'دروس مطلوبة مكتملة')}</p>
      {!a.available && <p className="text-sm text-muted-foreground">
        {!a.total_lessons ? t('This module needs published lessons before its assessment can unlock.', 'تحتاج هذه الوحدة إلى دروس منشورة قبل فتح تقييمها.')
          : a.remaining_lessons > 0
            ? t('Complete all lessons in this module to unlock the assessment.', 'أكمل جميع دروس هذه الوحدة لفتح التقييم.') + ' ' + a.remaining_lessons + t(' remaining.', ' متبقية.')
            : t('Complete the preceding module requirements to unlock this assessment.', 'أكمل متطلبات الوحدات السابقة لفتح هذا التقييم.')}
      </p>}
    </>}
    {a.latest && <dl className="space-y-1 text-sm">
      <div><dt className="inline text-muted-foreground">{t('Latest result: ', 'آخر نتيجة: ')}</dt><dd className="inline">{scoreLabel(a.latest, locale)}</dd></div>
      <div><dt className="inline text-muted-foreground">{t('Best final result: ', 'أفضل نتيجة نهائية: ')}</dt><dd className="inline">{a.best === null ? '—' : a.best + '%'}</dd></div>
      {!!a.latest.pending && <div className="text-amber-700 dark:text-amber-300">{t('Pending Review', 'قيد المراجعة')}</div>}
    </dl>}
    <div className="flex flex-wrap items-center gap-3">
      {a.version !== null && (a.available
        ? <Link href={root + '/' + a.module_id} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
            {a.attempts ? t('Retake Assessment', 'إعادة التقييم') : t('Start Assessment', 'ابدأ التقييم')}
          </Link>
        : <button type="button" disabled className="min-h-11 rounded-lg border px-4 text-sm font-semibold opacity-60">{t('Start Assessment', 'ابدأ التقييم')}</button>)}
      {a.latest && <Link href={root + '/results/' + a.latest.id} prefetch={false} className="rounded text-sm font-semibold text-primary underline">
        {t('View Results', 'عرض النتائج')}
      </Link>}
    </div>
  </section>
}
