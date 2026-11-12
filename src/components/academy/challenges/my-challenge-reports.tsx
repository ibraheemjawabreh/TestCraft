import Link from 'next/link'
import { FileText } from 'lucide-react'
import { FormattedDate } from '@/components/ui/formatted-date'
import { challengeReportsCopy } from '@/i18n/challenge-reports'
import type { Locale } from '@/i18n/config'
import type { ReportPreview } from '@/lib/academy/reports'
import { ReportStatus, reportClassification } from './report-status'

export function ReportPagination({ page, more, base, locale, anchor = '' }: {
  page: number; more: boolean; base: string; locale: Locale; anchor?: string
}) {
  if (page === 1 && !more) return null
  const t = challengeReportsCopy(locale)
  const link = (n: number) => base + (n > 1 ? '?page=' + n : '') + anchor
  const style = 'rounded-lg border px-3 py-2 text-sm hover:border-primary focus-visible:outline focus-visible:outline-primary'
  return <nav aria-label={t.myReports} className="flex flex-wrap items-center justify-between gap-2">
    {page > 1 && <Link className={style} prefetch={false} href={link(page - 1)}>{t.previous}</Link>}
    <span className="text-sm text-muted-foreground">{t.page} {new Intl.NumberFormat(locale).format(page)}</span>
    {more && <Link className={style} prefetch={false} href={link(page + 1)}>{t.next}</Link>}
  </nav>
}

export function MyChallengeReports({ reports, locale, base, page = 1, more = false, error = false, failedToLoad }: {
  reports: ReportPreview[]; locale: Locale; base: string; page?: number; more?: boolean; error?: boolean; failedToLoad?: string
}) {
  const t = challengeReportsCopy(locale)
  return <section id="my-reports" aria-labelledby="my-reports-title" className="scroll-mt-28 space-y-4 rounded-2xl border border-border bg-card/60 p-5 sm:p-6">
    <h2 id="my-reports-title" className="flex items-center gap-2 font-heading text-xl font-semibold">
      <FileText size={19} className="text-primary" aria-hidden="true" />{t.myReports}
    </h2>
    {error ? <p role="status" className="text-sm text-destructive">{failedToLoad}</p>
      : reports.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t.noReports}</p>
        : <ul className="space-y-3">
          {reports.map(report => {
            const classification = reportClassification(report.admin_classification, locale)
            const destination = base + '?report=' + report.id + (page > 1 ? '&page=' + page : '') + '#report-detail'
            return <li key={report.id} className="space-y-2 rounded-xl border border-border/70 bg-background/50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 dir="auto" className="min-w-0 break-words text-sm font-semibold">{report.title}</h3>
                <ReportStatus status={report.status} locale={locale} />
              </div>
              <p className="text-xs text-muted-foreground">
                <FormattedDate value={report.created_at} locale={locale} fallback="—" dateStyle="medium" />
                {report.attempt_id && <> · {t.attempt} <bdi>#{report.attempt_id.slice(0, 8)}</bdi></>}
                {classification && <> · {classification}</>}
              </p>
              {report.actual_result && <p dir="auto" className="line-clamp-2 break-words text-sm text-muted-foreground">{report.actual_result}</p>}
              {report.admin_feedback && <div className="rounded-lg bg-secondary/50 p-3 text-sm">
                <p className="mb-1 font-medium">{t.feedback}</p>
                <p dir="auto" className="line-clamp-3 whitespace-pre-wrap break-words text-muted-foreground">{report.admin_feedback}</p>
              </div>}
              <Link prefetch={false} href={destination} className="inline-block rounded py-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-primary">
                {t.viewReport}
              </Link>
            </li>
          })}
        </ul>}
    <ReportPagination page={page} more={more} base={base} locale={locale} anchor="#my-reports" />
  </section>
}
