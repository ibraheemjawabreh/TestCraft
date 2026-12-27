import { BookOpen, Bug, Lightbulb, Mail, MessageSquarePlus, ShieldCheck } from 'lucide-react'
import { withLearningRedirect } from '@/lib/auth/learning-redirect'
import Link from 'next/link'
import { siteConfig } from '@/config/site'
import { resolveLocale } from '@/lib/locale'
import { getVerifiedViewer } from '@/lib/auth/viewer'
import { OfficialPage, officialMetadata, type PageParams } from '@/components/marketing/official-page'

const copy = {
  ar: { title: 'تواصل معنا', intro: 'اختر موضوع رسالتك لفتح تطبيق البريد بعنوان جاهز، أو انسخ بريد مؤسّس المنصة واكتب إليه مباشرة. راجع رسالتك وأرسلها من تطبيق البريد.' },
  en: { title: 'Contact Us', intro: 'Choose a topic to open your email app with a subject line, or copy the founder’s email address. Review and send your message from your email app.' },
}

export async function generateMetadata({ params }: PageParams) {
  const locale = resolveLocale((await params).locale)
  return officialMetadata(locale, 'contact', copy[locale].title, locale === 'ar'
    ? 'تواصل مع TestCraft للإبلاغ عن مشكلة تقنية أو تصحيح محتوى تعليمي أو مشاركة اقتراح أو إرسال طلب يخص خصوصية بياناتك.'
    : 'Contact TestCraft for technical support, lesson corrections, feedback or privacy requests. Sign in to submit a report and track replies.')
}

export default async function Contact({ params }: PageParams) {
  const locale = resolveLocale((await params).locale)
  const ar = locale === 'ar'
  const t = (en: string, arabic: string) => ar ? arabic : en
  const topics = [
    [Mail, t('General inquiry', 'استفسار عام'), t('Tell us what you want to learn or ask about using the platform.', 'أخبرنا بما ترغب في تعلّمه أو اسأل عن استخدام المنصة.')],
    [Bug, t('Report a technical issue', 'الإبلاغ عن مشكلة تقنية'), t('Include the page, device, browser, steps, expected behavior and what happened. Remove private details from screenshots.', 'اذكر الصفحة والجهاز والمتصفح وخطوات تكرار المشكلة وما توقّعته وما حدث. أخفِ المعلومات الخاصة من لقطات الشاشة.')],
    [BookOpen, t('Correct a lesson or question', 'تصحيح درس أو سؤال'), t('Name the path, module, lesson or assessment and question number. Describe the issue and suggest a correction or source.', 'حدّد المسار والوحدة واسم الدرس أو التقييم ورقم السؤال. وضّح المشكلة واقترح تصحيحًا أو مرجعًا.')],
    [Lightbulb, t('Suggestions and feedback', 'الاقتراحات والملاحظات'), t('Which part of your learning experience would you change, and how would that help?', 'ما الذي ترغب في تغييره في تجربة التعلّم؟ وكيف سيساعدك ذلك؟')],
    [ShieldCheck, t('Privacy or account deletion', 'الخصوصية أو حذف الحساب'), t('Write from your registered email and specify whether you want access, correction, data deletion or account closure. Leave sensitive details out of the subject line.', 'راسلنا من بريد الحساب وحدّد إن كنت تطلب الاطّلاع أو التصحيح أو حذف البيانات أو إغلاق الحساب. تجنّب التفاصيل الحساسة في عنوان الرسالة.')],
  ] as const
  const email = siteConfig.creator.email
  const viewer = await getVerifiedViewer()
  return <OfficialPage locale={locale} {...copy[locale]}>
    <section aria-labelledby="in-app-feedback" className="academy-surface space-y-3 rounded-2xl p-6">
      <h2 id="in-app-feedback" className="font-heading text-xl font-semibold flex items-center gap-2">
        <MessageSquarePlus className="h-5 w-5 text-primary shrink-0" aria-hidden="true" />
        {t('In-app feedback & issue reporting', 'إرسال الملاحظات وبلاغات المنصة')}
      </h2>
      <p className="leading-7 text-muted-foreground">
        {t(
          'Signed-in learners and administrators can submit technical issues, lesson or assessment corrections, and feature suggestions directly inside TestCraft and track status updates and official replies.',
          'يمكن للمتعلّمين والمديرين المسجّلين إرسال البلاغات التقنية أو أخطاء المحتوى والتقييمات والاقتراحات مباشرة داخل TestCraft ومتابعة حالتها وردود الإدارة.',
        )}
      </p>
      <Link
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        href={viewer ? '/' + locale + '/feedback' : withLearningRedirect('/' + locale + '/login', '/' + locale + '/feedback')}
      >
        <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
        {viewer
          ? t('Send Feedback & Track Reports', 'إرسال ملاحظة ومتابعة البلاغات')
          : t('Sign in to Send Feedback', 'سجّل الدخول لإرسال ملاحظة')}
      </Link>
    </section>
    <section aria-labelledby="email" className="space-y-3">
      <h2 id="email" className="font-heading text-xl font-semibold">{t('Email the founder', 'بريد مؤسّس المنصة')}</h2>
      <a className="inline-block max-w-full select-all break-all font-heading text-xl font-bold text-primary underline underline-offset-4 sm:text-2xl" dir="ltr" href={'mailto:' + email}>{email}</a>
      <p className="leading-7 text-muted-foreground">{t('Never send passwords, verification codes, API keys or private student records.', 'لا ترسل كلمات مرور أو رموز تحقّق أو مفاتيح برمجية أو سجلات طلاب خاصة.')}</p>
    </section>
    <section className="space-y-4" aria-labelledby="topics">
      <h2 id="topics" className="font-heading text-2xl font-bold">{t('What can we help with?', 'كيف نقدر نساعدك؟')}</h2>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {topics.map(([Icon, title, help]) =>
          <li key={title} className="academy-surface rounded-xl p-5 last:md:col-span-2">
            <h3><a className="inline-flex min-h-10 items-center gap-3 rounded font-semibold text-primary underline underline-offset-4"
              href={'mailto:' + email + '?subject=' + encodeURIComponent('TestCraft — ' + title)}>
              <Icon className="shrink-0" size={20} aria-hidden="true" />{title}
            </a></h3>
            <p className="mt-2 leading-7 text-muted-foreground">{help}</p>
          </li>)}
      </ul>
      <Link className="inline-block py-2 font-semibold text-primary underline" href={'/' + locale + '/privacy#requests'}>
        {t('How to request access or deletion', 'كيف تطلب الاطّلاع على البيانات أو حذفها')}
      </Link>
    </section>
  </OfficialPage>
}
