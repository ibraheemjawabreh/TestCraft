import type { Dictionary } from '@/i18n/types'
import type { Locale } from '@/i18n/config'
import type { TesterProgressStats } from '@/lib/academy/progress'
import { LearningDashboard } from '@/components/learning/learning-dashboard'

export function ProgressDashboard({ progress, locale, displayName }: {
  progress: TesterProgressStats; dictionary: Dictionary; locale: Locale; displayName: string
}) {
  return <LearningDashboard snapshot={progress} locale={locale} name={displayName} />
}
