import Link from 'next/link'
import { ArrowRight, BookOpen, ClipboardCheck, Code2, Compass, FileCheck2, Globe2, Layers3, MessageSquareText, Route, ScanLine, Terminal } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import { readPublicSummary } from '@/lib/learning-catalog/public-summary'
import { MarketingShell } from './marketing-shell'
import { MarketingHero } from './marketing-hero'
import { marketingCopy } from './copy'
import s from './marketing.module.css'

export async function MarketingHomepage({ locale }: { locale: Locale }) {
  const copy = marketingCopy(locale), ar = locale === 'ar', prefix = '/' + locale
  const t = (en: string, arabic: string) => ar ? arabic : en
  const data = await readPublicSummary()
  const n = new Intl.NumberFormat(locale)
  const pathIcons = [Route, ScanLine, Terminal]
  const steps = [
    [BookOpen, t('Learn', 'تعلّم'), t('Study focused lessons in a clear sequence.', 'افهم المفاهيم عبر دروس مركّزة ومتسلسلة.')],
    [Code2, t('Practice', 'تدرّب'), t('Apply the concept through exercises and testing scenarios.', 'طبّق المفهوم من خلال تمارين وسيناريوهات اختبار.')],
    [ClipboardCheck, t('Assess', 'قيّم مهاراتك'), t('Complete module assessments and review the evidence.', 'أكمل تقييمات الوحدات وراجع إجاباتك وأدلتك.')],
    [Compass, t('Progress', 'تقدّم'), t('Follow your learning progress and educational milestones.', 'تابع تقدّم تعلّمك وإنجازاتك التعليمية.')],
  ] as const
  const features = [
    [Layers3, t('A curriculum with direction', 'منهج واضح الخطوات'), t('Paths, modules and lessons connect each new skill to the last.', 'تربط المسارات والوحدات والدروس كل مهارة جديدة بما تعلّمته.')],
    [Globe2, t('Arabic and English', 'العربية والإنجليزية'), t('Read and navigate in your preferred language, on any screen.', 'اقرأ وتنقّل بلغتك المفضّلة على مختلف الشاشات.')],
    [FileCheck2, t('Assessment with feedback', 'تقييم مع ملاحظات'), t('Automatic checks and manual review for written tasks, with saved results.', 'تصحيح تلقائي ومراجعة يدوية للمهام الكتابية، مع حفظ النتائج.')],
    [MessageSquareText, t('Progress that means something', 'تقدّم ذو معنى'), t('Track completed lessons, assessment participation and earned achievements.', 'تابع الدروس المكتملة ومشاركتك في التقييمات وإنجازاتك المكتسبة.')],
  ] as const
  return <MarketingShell locale={locale} publicOnly>
    <MarketingHero locale={locale} />
    <section className={s.band} aria-labelledby="platform-statistics">
      <div className={s.section}>
        <p className={s.eyebrow}>{t('Published curriculum', 'المنهج المنشور')}</p>
        <h2 id="platform-statistics" className={s.compactTitle}>{t('A clear route into software testing.', 'طريق واضح لتعلّم اختبار البرمجيات.')}</h2>
        {data ? <dl className={s.statGrid}>{([
          ['paths', t('Learning paths', 'مسارات تعلّم')], ['modules', t('Modules', 'وحدات')],
          ['lessons', t('Lessons', 'دروس')], ['assessments', t('Assessments', 'تقييمات')], ['tasks', t('Assessment tasks', 'مهام تقييم')],
        ] as const).map(([key, label]) => <div key={key}><dt>{label}</dt><dd data-stat={key}>{n.format(data[key])}</dd></div>)}</dl>
          : <p role="status" className={s.notice}>{copy.unavailable}</p>}
      </div>
    </section>
    <section id="learning-paths" className={s.section} aria-labelledby="learning-paths-title">
      <div className={s.sectionHeader}><div><p className={s.eyebrow}>{t('Choose your direction', 'اختر وجهتك')}</p>
        <h2 id="learning-paths-title">{t('Build skills in a useful order.', 'ابنِ مهاراتك بترتيب عملي.')}</h2></div></div>
      <div className={s.pathGrid}>{data?.catalog.map((path, index) => {
        const Icon = pathIcons[index % pathIcons.length]
        const title = (ar ? path.title_ar : path.title_en) || path.title_en || path.slug
        return <article key={path.id} className={s.pathCard}>
          <span className={s.pathIcon}><Icon size={26} aria-hidden="true" /></span>
          <h3>{title}</h3><p>{(ar ? path.description_ar : path.description_en) || copy.noDescription}</p>
          <ul className={s.counts}><li>{n.format(path.module_count)} {copy.modules}</li><li>{n.format(path.lesson_count)} {copy.lessons}</li><li>{n.format(path.assessment_count)} {t('assessments', 'تقييمات')}</li></ul>
          <Link className={s.textLink} href={prefix + '/learning-paths/' + path.slug} prefetch={false}>{copy.viewPath}<ArrowRight className={s.directional} size={16} aria-hidden="true" /></Link>
        </article>
      })}</div>
      {data && !data.catalog.length && <p className={s.notice}>{copy.empty}</p>}
    </section>
    <section id="how-it-works" className={s.band} aria-labelledby="learning-loop">
      <div className={s.section}><div className={s.sectionHeader}><div><p className={s.eyebrow}>{t('How TestCraft works', 'كيف تعمل TestCraft')}</p>
        <h2 id="learning-loop">{t('Learn it. Put it to work.', 'تعلّم المفهوم وطبّقه.')}</h2></div></div>
        <ol className={s.platformSteps}>{steps.map(([Icon, title, body], index) => <li key={title}>
          <span className={s.stepNumber} aria-hidden="true">0{index + 1}</span><Icon size={24} aria-hidden="true" /><h3>{title}</h3><p>{body}</p>
        </li>)}</ol>
      </div>
    </section>
    <section className={s.section} aria-labelledby="platform-features">
      <div className={s.sectionHeader}><div><p className={s.eyebrow}>{t('Made for deliberate practice', 'مصمّمة للتعلّم بالممارسة')}</p>
        <h2 id="platform-features">{t('The tools to keep learning.', 'أدوات تدعم استمرارك في التعلّم.')}</h2></div></div>
      <div className={s.featureGrid}>{features.map(([Icon, title, body]) => <article key={title}><Icon size={23} aria-hidden="true" /><h3>{title}</h3><p>{body}</p></article>)}</div>
    </section>
    <section className={s.section} aria-labelledby="final-call">
      <div className={s.finalCall}><div><p className={s.eyebrow}>TestCraft</p><h2 id="final-call">{t('Start with your next skill.', 'ابدأ بمهارتك التالية.')}</h2>
        <p className={s.lead}>{t('Choose a path. Study a lesson. Put your understanding to the test.', 'اختر مسارًا، تعلّم درسًا، ثم اختبر فهمك.')}</p></div>
        <Link className={s.primary} href={prefix + '/register'}>{copy.start}<ArrowRight className={s.directional} size={18} aria-hidden="true" /></Link>
      </div>
    </section>
  </MarketingShell>
}
