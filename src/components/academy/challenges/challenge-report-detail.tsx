import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/types'
import { attemptStatusLabel, challengeReportsCopy } from '@/i18n/challenge-reports'
import { safeReportEvidence } from '@/lib/academy/report-evidence'
import type { ReportDetail } from '@/lib/academy/reports'
import { localizedString } from '@/lib/i18n/content'
import { FormattedDate } from '@/components/ui/formatted-date'
import { ReportStatus, reportClassification } from './report-status'

export function ChallengeReportDetail({ report, locale, dictionary, back, standalone = false }: {
  report: ReportDetail; locale: Locale; dictionary: Dictionary; back: string; standalone?: boolean
}) {
  const t = challengeReportsCopy(locale)
  const challenge = report.challenge ? localizedString(report.challenge, locale, 'title', 'title') : null
  const classification = reportClassification(report.admin_classification, locale)
  const evidence = safeReportEvidence(report.evidence_url)
  const Heading = standalone ? 'h1' : 'h2'
  const severity = report.reported_severity?.toLowerCase()
  const severityLabel = severity === 'low' || severity === 'medium' || severity === 'high' || severity === 'critical'
    ? dictionary.academy[severity] : '—'
  const fields = [
    [dictionary.challengeLab.stepsToReproduce, report.steps_to_reproduce],
    [dictionary.challengeLab.expectedResult, report.expected_result],
    [dictionary.challengeLab.actualResult, report.actual_result],
    [dictionary.factory.lab.environment, report.environment],
  ]

  return <article id="report-detail" tabIndex={-1} aria-labelledby="report-title-detail" className="scroll-mt-28 space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <ReportStatus status={report.status} locale={locale} />
      <Link href={back} prefetch={false} className="rounded text-sm font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-primary">{t.closeReport}</Link>
    </div>
    <Heading id="report-title-detail" dir="auto" className="break-words font-heading text-2xl font-bold">{report.title}</Heading>
    <dl className="grid gap-3 rounded-xl border border-border/60 bg-background/50 p-4 text-sm sm:grid-cols-2">
      {challenge && <div><dt className="text-muted-foreground">{dictionary.academy.challenge}</dt><dd>{challenge}</dd></div>}
      <div><dt className="text-muted-foreground">{t.sent}</dt><dd>
        <FormattedDate value={report.created_at} locale={locale} fallback="—" dateStyle="medium" timeStyle="short" />
      </dd></div>
      <div><dt className="text-muted-foreground">{dictionary.challengeLab.reportedSeverity}</dt><dd>{severityLabel}</dd></div>
      <div><dt className="text-muted-foreground">{t.attempt}</dt><dd className="break-all">
        {report.attempt_id ? <><bdi>{report.attempt_id}</bdi>{report.attempt && <p>{attemptStatusLabel(report.attempt.status, locale)}</p>}</> : t.noAttempt}
      </dd></div>
    </dl>
    <dl className="space-y-4">
      {fields.map(([label, value]) => value ? <div key={label} className="space-y-1">
        <dt className="text-sm font-semibold">{label}</dt>
        <dd dir="auto" className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{value}</dd>
      </div> : null)}
    </dl>
    {evidence && <a href={evidence} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded text-sm font-medium text-primary underline">
      <ExternalLink size={15} aria-hidden="true" />{dictionary.factory.lab.evidence}
    </a>}
    <section aria-label={t.feedback} className="space-y-2 rounded-xl border border-border/60 bg-secondary/35 p-4">
      <h3 className="font-semibold">{t.feedback}</h3>
      {classification && <p className="text-sm font-medium">{classification}</p>}
      {report.reviewed_at && <p className="text-xs text-muted-foreground">{t.reviewedOn}{' '}
        <FormattedDate value={report.reviewed_at} locale={locale} fallback="—" dateStyle="medium" timeStyle="short" />
      </p>}
      <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{report.admin_feedback || t.noFeedback}</p>
      {report.attempt?.admin_feedback && report.attempt.admin_feedback !== report.admin_feedback && <div className="border-t pt-3">
        <h4 className="text-sm font-semibold">{t.attemptFeedback}</h4>
        <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{report.attempt.admin_feedback}</p>
      </div>}
    </section>
    <p className="text-sm text-muted-foreground">{t.historyReadOnly}</p>
  </article>
}
