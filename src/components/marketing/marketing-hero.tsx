import Link from 'next/link'
import { ArrowRight, BookOpen, ClipboardCheck, Route } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import { marketingCopy } from './copy'
import { QaWorkspace } from './qa-workspace'
import s from './marketing.module.css'

export function MarketingHero({ locale }: { locale: Locale }) {
  const t = marketingCopy(locale)
  const icons = [BookOpen, ClipboardCheck, Route]
  return <section className={s.hero} aria-labelledby="hero-heading">
    <div className={s.heroGrid}>
      <div className={s.heroCopy}>
        <p className={s.eyebrow}><span className={s.signal} />{t.heroTag}</p>
        <h1 id="hero-heading">{t.heroLine}<span>{t.heroAccent}</span></h1>
        <p className={s.lead}>{t.heroBody}</p>
        <div className={s.actions}>
          <Link className={s.primary} href={'/' + locale + '/register'}>{t.start}<ArrowRight className={s.directional} size={18} aria-hidden="true" /></Link>
          <Link className={s.secondary} href="#learning-paths">{t.explore}</Link>
        </div>
        <ul className={s.skills}>{t.skills.map((skill, index) => { const Icon = icons[index]; return <li key={skill}><Icon size={15} aria-hidden="true" />{skill}</li> })}</ul>
      </div>
      <QaWorkspace locale={locale} />
    </div>
  </section>
}
