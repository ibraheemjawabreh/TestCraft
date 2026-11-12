import Link from 'next/link'
import { ArrowLeft, CheckCircle2, FileText, Zap } from 'lucide-react'
import type { Dictionary } from '@/i18n/types'
import type { Locale } from '@/i18n/config'
import type { ChallengeAttemptSummary, TesterChallenge } from '@/lib/academy/challenges'
import type { ReportDetail, ReportPreview } from '@/lib/academy/reports'
import { attemptStatusLabel, challengeReportsCopy } from '@/i18n/challenge-reports'
import { FormattedDate } from '@/components/ui/formatted-date'
import { Badge } from '@/components/ui/badge'
import { ChallengeInstructionsCard } from './challenge-instructions-card'
import { ChallengeReportDetail } from './challenge-report-detail'
import { ChallengeWorkspace } from './challenge-workspace'
import { MyChallengeReports } from './my-challenge-reports'

export function ChallengeLabPage({ challenge, latest, completed, earnedXp, allowed, history, selected, requestedReport, page, dictionary, locale }: {
  challenge: TesterChallenge
  latest: ChallengeAttemptSummary | null
  completed: boolean
  earnedXp: number
  allowed: boolean
  history: { reports: ReportPreview[]; more: boolean; error: unknown }
  selected: ReportDetail | null
  requestedReport: boolean
  page: number
  dictionary: Dictionary
  locale: Locale
}) {
  const t = challengeReportsCopy(locale)
  const base = '/' + locale + '/academy/challenges/' + challenge.id
  const difficulty = challenge.difficulty === 'Beginner' ? dictionary.academy.beginner
    : challenge.difficulty === 'Intermediate' ? dictionary.academy.intermediate
    : challenge.difficulty === 'Advanced' ? dictionary.academy.advanced : null
  const { low, medium, high, critical, submitting } = dictionary.academy

  return <div className="space-y-6" key={challenge.id}>
    <Link href={'/' + locale + '/academy/challenges'} prefetch={false}
      className="inline-flex items-center gap-2 rounded py-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-primary">
      <ArrowLeft size={16} className="rtl:rotate-180" aria-hidden="true" />{dictionary.academy.backToChallenges}
    </Link>
    <header className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-8">
      <div className="flex flex-wrap gap-2">
        {difficulty && <Badge variant="outline">{difficulty}</Badge>}
        <Badge variant="secondary">{!latest && !allowed ? t.lockedStatus : attemptStatusLabel(latest?.status, locale)}</Badge>
        {completed && <Badge variant="outline" className="gap-1 border-emerald-500/40">
          <CheckCircle2 size={14} aria-hidden="true" />{t.completed}
        </Badge>}
        {earnedXp > 0 && <Badge variant="outline" className="gap-1 border-primary/30">
          <Zap size={14} aria-hidden="true" />{t.earned} {new Intl.NumberFormat(locale).format(earnedXp)}
        </Badge>}
      </div>
      <h1 dir="auto" className="break-words font-heading text-3xl font-extrabold sm:text-4xl">{challenge.title}</h1>
      {challenge.description && <p dir="auto" className="max-w-3xl whitespace-pre-wrap break-words leading-relaxed text-muted-foreground">{challenge.description}</p>}
      <div className="flex flex-wrap gap-4 text-sm font-medium text-primary">
        <a href="#challenge-workspace" className="rounded hover:underline focus-visible:outline focus-visible:outline-primary">{t.workspace}</a>
        <a href="#my-reports" className="inline-flex items-center gap-1.5 rounded hover:underline focus-visible:outline focus-visible:outline-primary">
          <FileText size={15} aria-hidden="true" />{t.myReports}
        </a>
      </div>
    </header>

    {selected && <ChallengeReportDetail report={selected} locale={locale} dictionary={dictionary}
      back={base + (page > 1 ? '?page=' + page : '') + '#my-reports'} />}
    {requestedReport && !selected && <p role="status" className="rounded-lg border border-border p-4">{t.reportUnavailable}</p>}

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <ChallengeInstructionsCard dictionary={dictionary} scenario={challenge.scenario} instructions={challenge.instructions} />
        <ChallengeWorkspace challengeId={challenge.id} appKey={challenge.practical_app_key} status={latest?.status ?? null}
          allowed={allowed} locale={locale} resetReportsHref={page > 1 ? base + '#my-reports' : undefined}
          dictionary={{ academy: { low, medium, high, critical, submitting }, validation: dictionary.validation,
            challengeLab: dictionary.challengeLab, factory: { lab: dictionary.factory.lab } }} />
      </div>
      <div className="min-w-0 space-y-6">
        {latest?.admin_feedback && <section className="space-y-2 rounded-2xl border border-border bg-card/60 p-5">
          <h2 className="font-heading text-lg font-semibold">{t.attemptFeedback}</h2>
          <p className="text-sm text-muted-foreground">{attemptStatusLabel(latest.status, locale)}
            {latest.reviewed_at && <> · <FormattedDate value={latest.reviewed_at} locale={locale} fallback="—" dateStyle="medium" /></>}
          </p>
          <p dir="auto" className="whitespace-pre-wrap break-words text-sm">{latest.admin_feedback}</p>
        </section>}
        <MyChallengeReports reports={history.reports} locale={locale} base={base} page={page} more={history.more}
          error={!!history.error} failedToLoad={dictionary.academy.failedToLoad} />
      </div>
    </div>
  </div>
}
