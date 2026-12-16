import Link from 'next/link'
import { resolveLocale } from '@/lib/locale'
import { requireAdmin } from '@/lib/auth/require-admin'
import { language } from '@/lib/assessments/copy'
import type { PageProps } from '@/lib/admin/workspace'
export default async function Archive({ params }: PageProps) {
  const locale = resolveLocale((await params).locale),
    t = language(locale)
  await requireAdmin(locale)
  const links = [
    ['reviews', t('Legacy review queue · pending work', 'مراجعات التحديات المعلّقة')],
    ['challenges', t('Legacy challenges and submissions', 'التحديات القديمة وتسليماتها')],
    ['reports', t('Bug reports', 'تقارير الأخطاء')],
    ['labs', t('Lab templates', 'قوالب المختبرات')],
    ['analytics', t('Historical analytics', 'التحليلات التاريخية')],
  ]
  return (
    <section className="panel">
      <h1>{t('Archive', 'الأرشيف')}</h1>
      <p className="hint my-3">
        {t(
          'Historical records and outstanding reviews. These do not contribute to current learning progress.',
          'السجلات القديمة والمراجعات المتبقية. لا تؤثر في تقدّم التعلّم الحالي.',
        )}
      </p>
      {links.map(([path, title]) => (
        <Link key={path} className="row text-primary hover:underline" href={'/' + locale + '/admin/' + path}>
          {title}
        </Link>
      ))}
    </section>
  )
}
