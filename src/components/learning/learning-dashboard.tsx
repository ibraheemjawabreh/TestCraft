import Link from 'next/link'
import { BookOpen, CheckCircle2, ClipboardCheck, Clock3, Layers3 } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import type { LearningSnapshot } from '@/lib/learning/data'
import { ModuleAssessmentCard } from '@/components/assessments/module-assessment-card'
import { Achievements } from './achievements'

export function LearningDashboard({ snapshot: s, locale, name, compact = false }: {
  snapshot: LearningSnapshot; locale: Locale; name: string; compact?: boolean
}) {
  const ar = locale === 'ar'
  const t = (en: string, arabic: string) => ar ? arabic : en
  const prefix = '/' + locale
  const n = new Intl.NumberFormat(locale)
  const stats = [
    [t('Completed lessons', 'الدروس المكتملة'), s.completed + '/' + s.total, BookOpen],
    [t('Completed modules', 'الوحدات المكتملة'), s.completed_modules + '/' + s.modules, Layers3],
    [t('Completed paths', 'المسارات المكتملة'), n.format(s.completed_paths), CheckCircle2],
    [t('Submitted assessments', 'التقييمات المرسلة'), n.format(s.submitted_assessments), ClipboardCheck],
    [t('Pending manual reviews', 'المهام قيد المراجعة'), n.format(s.pending_reviews), Clock3],
  ] as const
  const destination = s.next.lesson_id ? prefix + '/academy/lessons/' + s.next.lesson_id : prefix + '/learning-paths'
  return <div className="mx-auto max-w-6xl space-y-8">
    <header className="academy-hero space-y-4 rounded-2xl p-6 sm:p-9">
      <p className="text-sm font-semibold text-primary">{compact ? t('Student Home', 'رئيسية الطالب') : t('My Progress', 'تقدّمي')}</p>
      <h1 className="break-words font-heading text-3xl font-bold sm:text-4xl">{compact ? t('Welcome, ', 'أهلًا، ') : ''}<bdi>{name}</bdi></h1>
      <p className="max-w-2xl text-muted-foreground">{t('Lesson completion tracks your learning. Assessment results and feedback are shown separately.', 'يقيس إكمال الدروس تقدّم تعلّمك، وتُعرض نتائج التقييمات والملاحظات بشكل منفصل.')}</p>
      <div className="flex flex-wrap gap-3">
        <Link href={destination} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-primary-foreground">{t('Continue Learning', 'تابع التعلّم')}</Link>
        <Link href={prefix + '/learning-paths'} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border px-4">{t('Learning Paths', 'مسارات التعلّم')}</Link>
        <Link href={prefix + '/academy/assessments'} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border px-4">{t('My Assessments', 'تقييماتي')}</Link>
      </div>
    </header>
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">{stats.map(([label, value, Icon]) =>
      <div className="min-w-0 rounded-xl border bg-card p-4" key={label}>
        <Icon className="mb-2 size-5 text-primary" aria-hidden="true" /><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-2 text-xl font-semibold tabular-nums">{value}</dd>
      </div>)}</dl>
    <p className="text-sm text-muted-foreground">{s.accessible} {t('published lessons currently accessible. Percentages use published lessons, without assessment scores.', 'دروس منشورة متاحة لك حاليًا. تُحسب النسب من الدروس المنشورة دون درجات التقييمات.')}</p>
    {s.recent && <section className="space-y-2 rounded-xl border bg-card p-5">
      <h2 className="font-semibold">{t('Last lesson opened', 'آخر درس فتحته')}</h2>
      <Link className="text-primary underline" href={prefix + '/academy/lessons/' + s.recent.id} prefetch={false}>{s.recent.title[locale]}</Link>
    </section>}
    <section className="space-y-3" aria-labelledby="path-progress-heading">
      <h2 id="path-progress-heading" className="font-heading text-xl font-semibold">{t('Learning path completion', 'إكمال مسارات التعلّم')}</h2>
      <div className="grid gap-3 md:grid-cols-3">{s.paths.map(path => {
        const pct = path.total > 0 ? Math.round(100 * path.completed / path.total) : 0
        const label = locale === 'ar' ? path.title_ar : path.title_en
        return <article key={path.id} className="space-y-3 rounded-xl border bg-card p-4">
          <Link href={prefix + '/learning-paths/' + path.slug} prefetch={false} className="rounded font-semibold hover:text-primary">{label}</Link>
          <p className="text-sm text-muted-foreground">{path.completed}/{path.total} {t('lessons', 'دروس')} · {pct}%</p>
          <progress className="h-2 w-full accent-primary" aria-label={label} value={path.completed} max={Math.max(1, path.total)} />
          <p className="text-xs text-muted-foreground">{path.completed_modules}/{path.modules} {t('modules completed', 'وحدات مكتملة')}</p>
        </article>
      })}</div>
    </section>
    {!compact && <section className="space-y-3" aria-labelledby="assessment-progress-heading">
      <h2 id="assessment-progress-heading" className="font-heading text-xl font-semibold">{t('Assessment participation and results', 'المشاركة في التقييمات والنتائج')}</h2>
      <p className="text-sm text-muted-foreground">{t('A submission is participation. A pending score is provisional. Assessment scores never lock the next module.', 'يمثّل الإرسال مشاركة، وتبقى الدرجة أولية أثناء المراجعة. لا تقفل درجات التقييمات الوحدة التالية.')}</p>
      <div className="grid gap-3 md:grid-cols-2">{s.assessments.map(a => <ModuleAssessmentCard key={a.module_id} assessment={a} locale={locale} />)}</div>
    </section>}
    {compact ? <Link href={prefix + '/academy/badges'} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border px-4">
      {t('Learning achievements', 'الإنجازات التعليمية')} · {s.achievements.filter(b => b.earned || b.earned_at).length}
    </Link> : <Achievements badges={s.achievements} locale={locale} />}
  </div>
}
