import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Circle, ClipboardCheck, LockKeyhole } from 'lucide-react'
import { resolveLocale } from '@/lib/locale'
import { getLocalizedContent } from '@/lib/i18n/content'
import { readCatalog, readPathAssessmentModules, readPathStudy } from '@/lib/learning-catalog/data'
import { requireTester } from '@/lib/auth/require-tester'
import { accountIdentity } from '@/lib/auth/account-identity'
import { getDictionary } from '@/i18n/get-dictionary'
import { AcademyLayout } from '@/components/academy/academy-layout'
import { marketingCopy } from '@/components/marketing/copy'
import { PathCounts } from '@/components/marketing/path-grid'
import s from '@/components/marketing/marketing.module.css'

type Props = { params: Promise<{ locale: string; slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: marketingCopy(resolveLocale((await params).locale)).paths }
}

export default async function PathDetails({ params }: Props) {
  const { locale: raw, slug } = await params
  const locale = resolveLocale(raw)
  const t = marketingCopy(locale)
  const prefix = '/' + locale
  const suffix = '/learning-paths/' + encodeURIComponent(slug)
  const { user, profile } = await requireTester(locale, prefix + suffix)
  const catalog = readCatalog(slug)
  const [paths, study, dictionary, assessmentModules] = await Promise.all([
    catalog,
    readPathStudy(slug),
    getDictionary(locale),
    catalog.then(paths => {
      const path = paths?.[0]
      return path ? readPathAssessmentModules(path.id) : new Set<string>()
    }),
  ])
  const account = accountIdentity(user, profile, locale)
  if (paths === null) return <AcademyLayout locale={locale} dictionary={dictionary} account={account}>
    <section className={s.catalog}><h1 className={s.eyebrow}>{t.paths}</h1><p className={s.notice} role="status">{t.unavailable}</p></section>
  </AcademyLayout>
  const path = paths[0]
  if (!path) notFound()

  const completed = new Set(study?.completed)
  const available = new Set(study?.available)
  const format = new Intl.NumberFormat(locale)
  const canLaunch = path.lesson_count > 0 && !!study?.lesson_id
  const academy = prefix + '/academy?path=' + path.id
  const action = canLaunch ? (study?.started ? t.continue : t.start) : t.academy
  const destination = canLaunch ? prefix + suffix + '/start' : academy
  return (
    <AcademyLayout locale={locale} dictionary={dictionary} account={account}>
      <div className={s.catalog}>
        <section className={s.detailHero} aria-labelledby="path-title">
          <div className={s.listingHeroInner}>
            <Link href={prefix + '/learning-paths'} className={s.textLink}><ArrowLeft size={17} className={s.directional} aria-hidden="true" />{t.allPaths}</Link>
            <p className={s.eyebrow}>{t.pathLabel}</p>
            <h1 id="path-title">{getLocalizedContent(path, 'title', locale)}</h1>
            <p className={s.lead}>{getLocalizedContent(path, 'description', locale) || t.noDescription}</p>
            <PathCounts path={path} locale={locale} />
            <div className={s.actions}>
              <a className={s.primary} href={destination}>{action}<ArrowRight className={s.directional} size={17} aria-hidden="true" /></a>
            </div>
          </div>
        </section>
        <div className={s.detailGrid}>
          <section aria-labelledby="course-outline">
            <h2 id="course-outline">{t.outline}</h2>
            <div className={s.outline}>
              {path.modules.map((module, index) => (
                <details key={module.id} open={index === 0}>
                  <summary><span className={s.moduleNumber}>{format.format(index + 1)}</span>
                    <span><strong>{getLocalizedContent(module, 'title', locale)}</strong><br /><small>{format.format(module.lessons.length)} {t.lessons}</small></span>
                    <ChevronDown size={17} aria-hidden="true" />
                  </summary>
                  <div className={s.moduleBody}>
                    {getLocalizedContent(module, 'description', locale) && <p>{getLocalizedContent(module, 'description', locale)}</p>}
                    {module.lessons.length ? <ol>{module.lessons.map(lesson => {
                      const canOpen = available.has(lesson.id)
                      const status = !study ? null : completed.has(lesson.id) ? 'completed' : canOpen ? 'ready' : 'locked'
                      const Icon = status === 'completed' ? CheckCircle2 : status === 'locked' ? LockKeyhole : Circle
                      const title = getLocalizedContent(lesson, 'title', locale)
                      return <li className={s.lessonRow} key={lesson.id}>
                        <Icon size={15} aria-hidden="true" />
                        {status === 'completed' && canOpen
                          ? <Link href={prefix + '/academy/lessons/' + lesson.id} prefetch={false}
                              className={s.lessonTitle + ' rounded text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring'}>
                              {title}
                            </Link>
                          : <span className={s.lessonTitle}>{title}</span>}
                        <span className={s.lessonMeta}>{!!lesson.estimated_minutes && <span>{format.format(lesson.estimated_minutes)} {t.minutes}</span>}
                          {status && <span className={s.lessonState} data-state={status}>{t[status]}</span>}</span>
                      </li>
                    })}</ol> : <p>{t.emptyModule}</p>}
                    {assessmentModules.has(module.id) && (
                      <div className="border-t pt-3">
                        <Link href={prefix + '/academy/assessments/' + module.id} prefetch={false}
                          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                          <ClipboardCheck size={16} aria-hidden="true" />
                          {locale === 'ar' ? 'تقييم الوحدة' : 'Practice Module'}
                        </Link>
                      </div>
                    )}
                  </div>
                </details>
              ))}
              {!path.modules.length && <p className={s.notice}>{t.emptyModule}</p>}
            </div>
          </section>
          <aside className={s.progressPanel}>
            <h2>{t.yourProgress}</h2>
            {study ? <>
              <p>{format.format(completed.size)} / {format.format(path.lesson_count)} {t.completedLessons}</p>
              <progress aria-label={t.yourProgress} value={completed.size} max={Math.max(1,path.lesson_count)} />
              {!canLaunch && <p>{t.noNext}</p>}
            </> : <p>{t.studyUnavailable}</p>}
          </aside>
        </div>
      </div>
    </AcademyLayout>
  )
}
