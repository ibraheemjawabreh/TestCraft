import Link from 'next/link'
import { ArrowRight, BookOpen, Bug, CheckCircle2, FlaskConical, ListChecks } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import { MarketingShell } from './marketing-shell'
import { MarketingHero } from './marketing-hero'
import { marketingCopy } from './copy'
import s from './marketing.module.css'

export function MarketingHomepage({ locale }: { locale: Locale }) {
  const t = marketingCopy(locale)
  const stepIcons = [BookOpen, FlaskConical, CheckCircle2]
  return (
    <MarketingShell locale={locale} publicOnly>
      <MarketingHero locale={locale} />
      <section className={s.band} aria-labelledby="learning-loop">
        <div className={s.section}>
          <div className={s.sectionHeader}><div><p className={s.eyebrow}>{t.howTag}</p><h2 id="learning-loop">{t.howTitle}</h2></div></div>
          <ol className={s.steps}>
            {t.steps.map(([title, body], i) => { const Icon = stepIcons[i]; return (
              <li className={s.reveal} key={title}>
                <span className={s.stepNumber} aria-hidden="true">0{i+1}</span>
                <Icon size={24} aria-hidden="true" /><h3>{title}</h3><p>{body}</p>
              </li>
            ) })}
          </ol>
        </div>
      </section>
      <section className={s.section} aria-labelledby="practical-challenges">
        <div className={s.lab}>
          <div><p className={s.eyebrow}><Bug size={16} aria-hidden="true" />{t.labTag}</p>
            <h2 id="practical-challenges">{t.labTitle}</h2><p className={s.lead}>{t.labBody}</p>
            <Link className={s.textLink} href={`/${locale}/register`}>{t.signup}<ArrowRight size={17} className={s.directional} aria-hidden="true" /></Link>
          </div>
          <div className={s.issueCard}>
            <p className={s.eyebrow}><ListChecks size={17} aria-hidden="true" />{t.labCase}</p><h3>{t.labIssue}</h3>
            <dl><div><dt>{t.demoExpected}</dt><dd>{t.labExpected}</dd></div><div><dt>{t.demoObserved}</dt><dd>{t.labObserved}</dd></div></dl>
          </div>
        </div>
      </section>
    </MarketingShell>
  )
}
