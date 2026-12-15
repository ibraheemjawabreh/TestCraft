import { Award, BookOpen, CheckCircle2, Compass, GraduationCap, LockKeyhole, Medal, Target } from 'lucide-react'
import { FormattedDate } from '@/components/ui/formatted-date'
import type { Locale } from '@/i18n/config'
import type { Achievement } from '@/lib/learning/data'
import { ReconcileAchievements } from './reconcile-achievements'

export function Achievements({ badges, locale }: { badges: Achievement[]; locale: Locale }) {
  const ar = locale === 'ar'
  return <section className="space-y-4" aria-labelledby="achievements-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="achievements-heading" className="font-heading text-xl font-semibold">{ar ? 'الإنجازات التعليمية' : 'Learning achievements'}</h2>
      <ReconcileAchievements locale={locale} />
    </div>
    <p className="text-sm text-muted-foreground">{ar ? 'إنجازات مبنية على التعلّم. لا تمثّل شهادات مهنية.' : 'Milestones based on learning. These are not professional certifications.'}</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{badges.map(badge => {
      const earned = badge.earned || !!badge.earned_at
      const Icon = badge.rule === 'path' ? GraduationCap : badge.rule === 'score' ? Medal
        : badge.rule === 'lessons' ? BookOpen : badge.rule === 'explorer' ? Compass : badge.rule === 'module' ? Target : Award
      const measurable = !badge.legacy && badge.value !== null && badge.target !== null && badge.target > 0
      return <article key={badge.id} data-achievement={badge.key} className={'min-w-0 space-y-3 rounded-xl border bg-card p-4 ' + (earned ? 'border-primary/40' : '')}>
        <div className="flex items-center justify-between"><Icon className={'size-6 ' + (earned ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
          {earned ? <CheckCircle2 size={17} className="text-primary" aria-hidden="true" /> : <LockKeyhole size={17} className="text-muted-foreground" aria-hidden="true" />}</div>
        <h3 className="font-semibold">{badge.name[locale] || badge.name.en}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{badge.description[locale] || badge.description.en}</p>
        <p className="text-xs font-semibold">{badge.legacy ? (ar ? 'إنجاز سابق محفوظ' : 'Archived achievement') : earned ? (ar ? 'مكتسب' : 'Earned') : (ar ? 'مغلق' : 'Locked')}</p>
        {badge.earned_at && <FormattedDate value={badge.earned_at} locale={locale} dateStyle="medium" />}
        {measurable && <div className="space-y-1 text-xs">
          {badge.rule === 'score'
            ? <p>{ar ? 'أفضل درجة نهائية: ' : 'Best finalized score: '}{Math.floor(badge.value!)}% · {ar ? 'المطلوب ' : 'Requires '}{badge.target}%</p>
            : <><p>{Math.min(badge.value!, badge.target!)}/{badge.target} {badge.rule === 'module' ? (ar ? 'دروس أقرب وحدة للإكمال' : 'lessons in the nearest module') : ''}</p>
              <progress className="h-2 w-full accent-primary" aria-label={badge.name[locale]} value={Math.min(badge.value!, badge.target!)} max={badge.target!} /></>}
        </div>}
      </article>
    })}</div>
  </section>
}
