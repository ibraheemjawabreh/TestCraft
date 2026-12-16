import { Badge } from '@/components/ui/badge'
import { challengeReportsCopy } from '@/i18n/challenge-reports'
import type { Locale } from '@/i18n/config'

export function ReportStatus({ status, locale }: { status: string | null; locale: Locale }) {
  const t = challengeReportsCopy(locale)
  const label = status === 'Pending' ? t.pending : status === 'Reviewed' ? t.reviewed : status === 'Rejected' ? t.rejected : t.unknown
  const color = status === 'Pending' ? 'border-amber-500/30 text-amber-700 dark:text-amber-300'
    : status === 'Reviewed' ? 'border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
    : status === 'Rejected' ? 'border-red-500/30 text-red-700 dark:text-red-300' : 'text-muted-foreground'
  return <Badge variant="outline" className={color}>{label}</Badge>
}

export function reportClassification(value: string | null, locale: Locale) {
  const t = challengeReportsCopy(locale)
  switch (value) {
    case 'valid_bug': return t.validBug
    case 'duplicate': return t.duplicate
    case 'not_a_bug': return t.notBug
    case 'needs_improvement': return t.improvement
    default: return null
  }
}
