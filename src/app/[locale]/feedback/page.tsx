import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { resolveLocale } from '@/lib/locale'
import { getDictionary } from '@/i18n/get-dictionary'
import { requireAuthenticatedUser } from '@/lib/auth/require-authenticated-user'
import { accountIdentity } from '@/lib/auth/account-identity'
import { SiteHeader } from '@/components/layout/site-header'
import { AccountMenu } from '@/components/layout/account-menu'
import { TesterFooter } from '@/components/layout/tester-footer'
import { FeedbackPortal } from '@/components/feedback/feedback-portal'
import { feedbackCopy } from '@/lib/feedback/copy'
import { readMyFeedback } from '@/lib/feedback/data'
import { FEEDBACK_CATEGORIES, type FeedbackCategory } from '@/lib/feedback/model'
import { getAppVersion, sanitizePagePath } from '@/lib/feedback/sanitize'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default async function FeedbackPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ from?: string; category?: string; page?: string }>
}) {
  const { locale: routeLocale } = await params
  const locale = resolveLocale(routeLocale)
  const q = await searchParams

  const [dictionary, { user, profile }] = await Promise.all([
    getDictionary(locale),
    requireAuthenticatedUser(locale),
  ])

  const account = accountIdentity(user, profile, locale)
  const isAdmin = profile.role === 'admin'
  const page = typeof q.page === 'string' && /^\d{1,6}$/.test(q.page) ? Number(q.page) : 0
  const { data: items, error } = await readMyFeedback(user.id, page)

  const sanitizedFrom = sanitizePagePath(typeof q.from === 'string' ? q.from : undefined)
  const initialCategory =
    typeof q.category === 'string' && (FEEDBACK_CATEGORIES as readonly string[]).includes(q.category)
      ? (q.category as FeedbackCategory)
      : undefined
  const BackIcon = locale === 'ar' ? ArrowRight : ArrowLeft
  const copy = feedbackCopy(locale)

  return (
    <div className="academy-shell flex min-h-svh flex-col text-foreground transition-colors">
      <a
        href="#feedback-main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-card focus:p-3"
      >
        {locale === 'ar' ? 'انتقل إلى المحتوى' : 'Skip to content'}
      </a>

      {isAdmin ? (
        <header className="academy-header sticky top-0 z-40 border-b backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
            <Link
              href={`/${locale}/admin`}
              className="inline-flex items-center gap-2 rounded-lg py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <BackIcon className="h-4 w-4" aria-hidden="true" />
              {dictionary.settings.backToDashboard}
            </Link>
            <AccountMenu account={account} locale={locale} admin adminRole={locale === 'ar' ? 'إدارة' : 'Admin'} />
          </div>
        </header>
      ) : (
        <SiteHeader
          locale={locale}
          role="tester"
          accountMenu={<AccountMenu account={account} locale={locale} admin={false} />}
        />
      )}

      <main id="feedback-main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 py-8 sm:px-6 md:py-10">
        <title>{`${copy.title} — TestCraft`}</title>
        <FeedbackPortal
          locale={locale}
          page={page}
          initialItems={items?.slice(0, 20) ?? []}
          initialError={error}
          initialFromPath={sanitizedFrom}
          initialCategory={initialCategory}
          appVersion={getAppVersion()}
        />
        {!error && (page > 0 || (items?.length ?? 0) > 20) && (
          <nav aria-label={copy.myFeedback} className="mt-6 flex gap-6">
            {page > 0 && <Link className="py-3 underline" href={'/' + locale + '/feedback?page=' + (page - 1) + '#my-feedback-heading'}>
              {locale === 'ar' ? 'الأحدث' : 'Newer reports'}
            </Link>}
            {(items?.length ?? 0) > 20 && <Link className="py-3 underline" href={'/' + locale + '/feedback?page=' + (page + 1) + '#my-feedback-heading'}>
              {locale === 'ar' ? 'الأقدم' : 'Older reports'}
            </Link>}
          </nav>
        )}
      </main>

      {!isAdmin && <TesterFooter dictionary={dictionary} locale={locale} />}
    </div>
  )
}
