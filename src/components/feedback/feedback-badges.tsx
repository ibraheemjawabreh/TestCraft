import { Badge } from '@/components/ui/badge'
import { feedbackCopy } from '@/lib/feedback/copy'
import type { FeedbackCategory, FeedbackPriority, FeedbackStatus } from '@/lib/feedback/model'
import type { Locale } from '@/i18n/config'

const STATUS_STYLE: Record<FeedbackStatus, string> = {
  submitted: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  in_review: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  in_progress: 'border-primary/35 bg-primary/10 text-primary',
  resolved: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  closed: 'border-border bg-muted text-muted-foreground',
}

const PRIORITY_STYLE: Record<FeedbackPriority, string> = {
  low: 'border-border bg-muted text-muted-foreground',
  medium: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  high: 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  critical: 'border-destructive/40 bg-destructive/15 text-destructive',
}

export function FeedbackStatusBadge({ status, locale }: { status: FeedbackStatus; locale: Locale }) {
  const label = feedbackCopy(locale).statuses[status] ?? status
  return (
    <Badge variant="outline" className={STATUS_STYLE[status]}>
      {label}
    </Badge>
  )
}

export function FeedbackPriorityBadge({ priority, locale }: { priority: FeedbackPriority; locale: Locale }) {
  const label = feedbackCopy(locale).priorities[priority] ?? priority
  return (
    <Badge variant="outline" className={PRIORITY_STYLE[priority]}>
      {label}
    </Badge>
  )
}

export function FeedbackCategoryBadge({ category, locale }: { category: FeedbackCategory; locale: Locale }) {
  const label = feedbackCopy(locale).categories[category]?.label ?? category
  return <Badge variant="secondary">{label}</Badge>
}
