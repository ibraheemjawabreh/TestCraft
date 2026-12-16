import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { resolveLocale } from '@/lib/locale'
import { SiteHeader } from '@/components/layout/site-header'

export default async function AuthLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale)
  return <div className="academy-shell flex min-h-svh flex-col">
    <SiteHeader locale={locale} publicOnly hideAuthActions />
    <main className="grid w-full flex-1 place-items-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-3">
        <Link href={`/${locale}`} className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ArrowLeft size={18} aria-hidden="true" className="rtl:rotate-180" />
          {locale === 'ar' ? 'العودة للصفحة العامة' : 'Back to the homepage'}
        </Link>
        {children}
      </div>
    </main>
  </div>
}
