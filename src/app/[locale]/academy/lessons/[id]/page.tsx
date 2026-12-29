import { Suspense } from 'react'
import { LessonProgress, PathProgress } from '@/components/academy/learning/lesson-progress'
import { readActivities } from '@/lib/academy/activities'
import { getVerifiedViewer } from '@/lib/auth/viewer'
import { resolveLocale } from '@/lib/locale'
import { LessonActivities } from '@/components/academy/learning/lesson-activities'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowRight } from 'lucide-react'

import { requireTester } from '@/lib/auth/require-tester'
import { getDictionary } from '@/i18n/get-dictionary'
import { getLessonWithModuleGate } from '@/lib/academy/services/LessonService'
import { wasLessonOpenedRecently } from '@/lib/academy/lesson-open'
import { LessonOpenTracker } from '@/components/academy/learning/lesson-open-tracker'
import { LessonViewer } from '@/components/academy/learning/lesson-viewer'
import { LessonActions } from '@/components/academy/learning/lesson-actions'
import { ModuleAssessmentCard } from '@/components/assessments/module-assessment-card'
import { readPathAssessmentModules } from '@/lib/learning-catalog/data'
import type { Locale } from '@/i18n/config'

async function LessonAssessment({ pathId, moduleId, locale }: { pathId: string; moduleId: string; locale: Locale }) {
  const assessment = (await readPathAssessmentModules(pathId)).get(moduleId)
  return assessment ? <ModuleAssessmentCard assessment={assessment} locale={locale} /> : null
}

export default async function TesterLessonPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>
}) {
  const { locale: routeLocale, id } = await params
  const locale = resolveLocale(routeLocale)

  const viewer = getVerifiedViewer()
  // Start the scoped exercise read with progress. On failure the client can retry.
  const exercises = viewer.then(context => context ? readActivities(context.db, id, context.user.id) : null).catch(() => null)
  const [dictionary, { user }, lessonResult] = await Promise.all([
    getDictionary(locale), requireTester(locale), getLessonWithModuleGate(id, locale),
  ])
  const isRtl = locale === 'ar'

  if (!lessonResult.data) {
    if (lessonResult.error === 'module_locked') {
      return (
        <div className="mx-auto max-w-xl py-16 text-center space-y-4">
          <div className="text-5xl">🔒</div>
          <h1 className="font-heading text-2xl font-bold text-foreground">
            {locale === 'ar' ? 'الموديول مغلق' : 'Module Locked'}
          </h1>
          <p className="text-muted-foreground">
            {locale === 'ar'
              ? 'يجب إكمال الدروس في الوحدة السابقة أولاً لفتح هذا الموديول والوصول إلى هذا الدرس.'
              : 'You must complete the lessons in the previous module first to unlock this module.'}
          </p>
          <Link
            href={`/${locale}/academy`}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {locale === 'ar' ? 'العودة للأكاديمية' : 'Back to Academy'}
          </Link>
        </div>
      )
    }

    // Redirect back to academy if lesson not found or unavailable
    redirect(`/${locale}/academy`)
  }

  const { lesson, progress, navigation: navigationResult } = lessonResult.data
  const navigation = navigationResult.data
  const nextLessonId = navigation?.next?.id ?? null
  const { questions, loading, failed, retry, noQuestions, moduleAssessment, shortAnswer, submit, needsReview, correct, incorrect, history, status, tryIt } = dictionary.factory

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {!wasLessonOpenedRecently(progress?.last_opened_at) && <LessonOpenTracker key={lesson.id} lessonId={lesson.id} hasProgress={!!progress} />}
      {/* Breadcrumb: Back + Module name */}
      <div className="flex items-center gap-2">
        <Link
          href={`/${locale}/academy?path=${lesson.learning_path_id}`}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          {isRtl ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
          {dictionary.learning.backToAcademy ?? 'Back to Academy'}
        </Link>
        {lesson.module_title && (
          <>
            <span className="text-muted-foreground/40">·</span>
            <span className="text-sm text-muted-foreground">{lesson.module_title}</span>
          </>
        )}
      </div>

      <nav className="flex flex-wrap items-center justify-between gap-3 text-sm" aria-label={locale === 'ar' ? 'تنقل الدرس' : 'Lesson navigation'}>
        {navigation?.previous ? <Link className="text-primary hover:underline" href={`/${locale}/academy/lessons/${navigation.previous.id}`}>{locale === 'ar' ? 'الدرس السابق' : 'Previous lesson'}</Link> : <span />}
        <div className="flex gap-3"><Link href={`/en/academy/lessons/${id}`} lang="en" aria-current={locale === 'en' ? 'page' : undefined}>English</Link><Link href={`/ar/academy/lessons/${id}`} lang="ar" aria-current={locale === 'ar' ? 'page' : undefined}>العربية</Link></div>
      </nav>
      <LessonProgress key={user.id + lesson.id + String(lesson.is_completed)}>
      {navigation && <PathProgress locale={locale} initial={{completed:navigation.completed,total:navigation.total}} />}
      {navigationResult.error && <p role="alert" className="text-sm text-destructive">{locale === 'ar' ? 'تعذر تحميل التنقل. يرجى إعادة المحاولة.' : 'Could not load lesson navigation. Please retry.'}</p>}
      {/* Lesson Content */}
      <LessonViewer lesson={lesson} dictionary={dictionary} locale={locale} />

      <Suspense key={lesson.id} fallback={<p role="status">{loading}</p>}>
      <LessonActivities initial={exercises} lessonId={lesson.id} locale={locale}
        dictionary={{ factory: { questions, loading, failed, retry, noQuestions, moduleAssessment, shortAnswer, submit, needsReview, correct, incorrect, history, status, tryIt } }} />
      </Suspense>

      {/* Actions */}
      <LessonActions key={lesson.id}
        lessonId={lesson.id}
        userId={user.id}
        isCompleted={lesson.is_completed}
        assessmentModule={null}
        refreshAssessment={!!navigation?.assessment}
        nextLessonId={nextLessonId}
        nextLessonAvailable={navigation?.next?.available ?? false}
        nextModule={!!navigation?.next && navigation.next.module_id !== lesson.module_id}
        pathId={lesson.learning_path_id}
        dictionary={{ learning: dictionary.learning, factory: { failed: dictionary.factory.failed } }}
        locale={locale}
      />
      </LessonProgress>
      {navigation?.assessment && lesson.module_id && (
        <Suspense fallback={<p role="status">{loading}</p>}>
          <LessonAssessment pathId={lesson.learning_path_id} moduleId={lesson.module_id} locale={locale} />
        </Suspense>
      )}
    </div>
  )
}
