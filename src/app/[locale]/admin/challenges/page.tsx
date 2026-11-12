import { resolveLocale } from '@/lib/locale'
import { Trophy, Target, LayoutDashboard, Bug, Zap, Layers } from 'lucide-react'

import { getDictionary } from '@/i18n/get-dictionary'
import { getAdminChallenges } from '@/lib/admin/challenges'
import { ChallengesTable } from '@/components/admin/challenges/challenges-table'
import { ChallengeStat } from '@/components/admin/challenges/challenge-stats'
import type { Locale } from '@/i18n/config'

interface ChallengesPageProps {
  params: Promise<{ locale: string }>
}

export default async function ChallengesPage({ params }: ChallengesPageProps) {
  const { locale: routeLocale } = await params
  const locale = resolveLocale(routeLocale)

  const dictionary = await getDictionary(locale)
  const { data: challenges, error } = await getAdminChallenges()

  const safeChallenges = challenges ?? []

  // Calculate stats
  const total = safeChallenges.length
  const practical = safeChallenges.filter(
    (c) => (c as unknown as { workflow_type?: string }).workflow_type === 'practical',
  ).length
  const legacy = safeChallenges.filter(
    (c) => (c as unknown as { workflow_type?: string }).workflow_type !== 'practical',
  ).length
  const totalBugs = safeChallenges.reduce((sum, c) => sum + c.hidden_bugs_count, 0)

  return (
    <div className="space-y-8 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
            {locale === 'ar' ? 'أرشيف التحديات القديمة' : 'Legacy Challenges'}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {locale === 'ar' ? 'راجع سجلات التحديات والمحاولات السابقة.' : 'Review historical challenges and their submissions.'}
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <ChallengeStat
          title={dictionary.admin.challenges.totalChallenges}
          value={total}
          icon={<LayoutDashboard className="h-5 w-5" />}
        />
        <ChallengeStat
          title="Practical"
          value={practical}
          icon={<Zap className="h-5 w-5 text-violet-500" />}
        />
        <ChallengeStat
          title="Legacy"
          value={legacy}
          icon={<Layers className="h-5 w-5 text-zinc-500" />}
        />
        <ChallengeStat
          title={dictionary.admin.challenges.totalHiddenBugs}
          value={totalBugs}
          icon={<Bug className="h-5 w-5" />}
        />
      </div>

      {/* Error state */}
      {error && (
        <div className="rounded-lg bg-destructive/15 p-4 text-destructive">
          {error}
        </div>
      )}

      {/* Table */}
      <ChallengesTable
        challenges={safeChallenges}
        dictionary={dictionary.admin.challenges}
        locale={locale}
      />
    </div>
  )
}
