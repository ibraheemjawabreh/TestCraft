import Link from 'next/link'
import { resolveLocale } from '@/lib/locale'
import { siteConfig } from '@/config/site'
import { readPublicSummary } from '@/lib/learning-catalog/public-summary'
import { getViewerProfile } from '@/lib/auth/viewer'
import { OfficialPage, officialMetadata, type PageParams } from '@/components/marketing/official-page'

const copy = {
  ar: { title: 'عن TestCraft', intro: 'منصة لتعلّم اختبار البرمجيات وضمان الجودة بالعربية والإنجليزية. نساعدك على تحويل متطلبات المنتج إلى اختبارات واضحة ونتائج يمكن لفريق التطوير التحقّق منها.' },
  en: { title: 'About TestCraft', intro: 'TestCraft teaches software testing and quality assurance in English and Arabic. Our goal is to help you turn product requirements into clear tests and findings a development team can verify.' },
}

export async function generateMetadata({ params }: PageParams) {
  const locale = resolveLocale((await params).locale)
  return officialMetadata(locale, 'about', copy[locale].title, copy[locale].intro)
}

export default async function About({ params }: PageParams) {
  const locale = resolveLocale((await params).locale)
  const ar = locale === 'ar'
  const t = (en: string, arabic: string) => ar ? arabic : en
  const [summary, viewer] = await Promise.all([readPublicSummary(), getViewerProfile()])
  const pathsHref = '/' + locale + (viewer?.profile?.role === 'tester' ? '/learning-paths' : '#learning-paths')
  const number = new Intl.NumberFormat(locale)
  const stats = summary && [
    [t('Learning paths', 'مسارات التعلّم'), summary.paths],
    [t('Modules', 'الوحدات'), summary.modules],
    [t('Lessons', 'الدروس'), summary.lessons],
    [t('Assessments', 'التقييمات'), summary.assessments],
  ] as const
  const heading = 'font-heading text-2xl font-bold'
  const text = 'mt-3 max-w-3xl leading-8 text-muted-foreground'
  return <OfficialPage locale={locale} {...copy[locale]}>
    <section>
      <h2 className={heading}>{t('Who can learn here?', 'لمن صُمّمت المنصة؟')}</h2>
      <p className={text}>{t('Start here if you are new to testing, studying software development or moving into QA. If you already test software, use the exercises to sharpen how you design cases, document defects and check web applications and APIs.', 'يمكنك البدء هنا إن كنت تتعلّم الاختبار لأول مرة أو تدرس تطوير البرمجيات أو تنتقل إلى مجال ضمان الجودة. وإذا كنت تعمل في الاختبار، يمكنك صقل مهارات تصميم الحالات وتوثيق الأخطاء وفحص تطبيقات الويب وواجهات البرمجة.')}</p>
    </section>
    <section>
      <h2 className={heading}>{t('From a requirement to a test', 'من المتطلّب إلى الاختبار')}</h2>
      <p className={text}>{t('Suppose a shop offers free delivery on orders of $50 or more. What happens at $49.99, $50 and $50.01? Predict the fee for each order, compare it with the result and describe how someone else could reproduce any difference.', 'تخيّل متجرًا يقدّم توصيلًا مجانيًا للطلبات التي تبلغ قيمتها 50 دولارًا أو أكثر. ماذا يحدث عند 49.99 و50 و50.01 دولارًا؟ حدّد رسوم التوصيل المتوقعة لكل طلب، وقارنها بالنتيجة الفعلية، ثم اشرح كيف يستطيع شخص آخر إعادة اختبار أي فرق وجدته.')}</p>
      <p className={text}>{t('Lessons introduce a technique, then exercises let you try it. Finish the lessons in a module to open its published assessment. Some tasks are checked automatically and others need a reviewer. Revisit completed lessons, read feedback and track progress and badges in your account.', 'تتعرّف في الدرس على أسلوب اختبار ثم تجرّبه في التمارين. أكمل دروس الوحدة لفتح تقييمها المنشور. تُصحَّح بعض المهام تلقائيًا وتحتاج أخرى إلى مراجعة بشرية. يمكنك العودة إلى الدروس المكتملة وقراءة الملاحظات ومتابعة تقدّمك وشاراتك في حسابك.')}</p>
    </section>
    {summary && stats ? <section className="space-y-5">
      <h2 className={heading}>{t('Published curriculum', 'المحتوى المنشور')}</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{stats.map(([label, value]) =>
        <div className="academy-surface flex flex-col-reverse gap-2 rounded-xl p-4" key={label}>
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="font-heading text-3xl font-bold text-primary">{number.format(value)}</dd>
        </div>)}</dl>
      <ul className="list-inside list-disc space-y-2 marker:text-primary">{summary.catalog.map(path =>
        <li key={path.id}>{(ar ? path.title_ar : path.title_en) || path.title_en || path.title_ar || path.slug}</li>)}</ul>
    </section> : <p role="status" className="text-muted-foreground">
      {t('The latest path list and counts could not be loaded. Please try again later.', 'تعذّر تحميل قائمة المسارات والأعداد الحالية. حاول مجددًا لاحقًا.')}
    </p>}
    <section className="border-t pt-7">
      <h2 className={heading}>{t('The founder', 'مؤسّس المنصة')}</h2>
      <p className={text}><bdi className="capitalize font-semibold text-foreground">{siteConfig.creator.name}</bdi>{t(' specializes in web development, mobile application development and software quality assurance. TestCraft brings these disciplines together by teaching how to examine software from both the developer’s and the user’s perspective.', ' متخصّص في تطوير الويب وتطبيقات الهاتف المحمول وضمان جودة البرمجيات. تجمع المنصة هذه المجالات في تمارين تساعدك على فحص المنتج من منظور المطوّر والمستخدم معًا.')}</p>
      <div className="mt-5 flex flex-wrap items-center gap-5">
        {viewer?.profile?.role !== 'admin' && <Link className="rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground" href={pathsHref}>{t('Explore learning paths', 'استكشف مسارات التعلّم')}</Link>}
        <Link className="font-semibold text-primary underline" href={'/' + locale + '/contact'}>{t('Contact us', 'تواصل معنا')}</Link>
      </div>
    </section>
  </OfficialPage>
}
