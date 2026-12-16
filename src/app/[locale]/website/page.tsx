import { MarketingHomepage } from '@/components/marketing/marketing-homepage'
import { requireAdmin } from '@/lib/auth/require-admin'
import { resolveLocale } from '@/lib/locale'
import Link from 'next/link'
export default async function Preview({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale)
  await requireAdmin(locale)
  return (
    <>
      <Link
        className="block bg-primary p-2 text-center text-sm text-primary-foreground"
        href={'/' + locale + '/admin'}
      >
        {locale === 'ar' ? 'العودة إلى الإدارة' : 'Back to dashboard'}
      </Link>
      <MarketingHomepage locale={locale} />
    </>
  )
}
