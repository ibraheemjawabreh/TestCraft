import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { z } from 'zod'
import { resolveLocale } from '@/lib/locale'
import { requireAdmin } from '@/lib/auth/require-admin'
import { FormattedDate } from '@/components/ui/formatted-date'
import {
  FeedbackCategoryBadge,
  FeedbackPriorityBadge,
  FeedbackStatusBadge,
} from '@/components/feedback/feedback-badges'
import { FeedbackTriageForm } from '@/components/feedback/feedback-triage-form'
import { feedbackCopy } from '@/lib/feedback/copy'
import { readAdminFeedbackDetail } from '@/lib/feedback/data'

export default async function AdminFeedbackDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>
}) {
  const { locale: raw, id } = await params
  const locale = resolveLocale(raw)
  const ar = locale === 'ar'
  const copy = feedbackCopy(locale)
  const BackIcon = ar ? ArrowRight : ArrowLeft

  const { user } = await requireAdmin(locale)
  if (!z.uuid().safeParse(id).success) notFound()

  const { data: detail, error } = await readAdminFeedbackDetail(user.id, id)
  if (error === 'not_found') notFound()
  if (!detail) {
    return (
      <div className="space-y-4">
        <Link href={`/${locale}/admin/feedback`} className="inline-flex items-center gap-2 text-sm text-primary underline">
          <BackIcon className="h-4 w-4" aria-hidden="true" />
          {copy.admin.backToList}
        </Link>
        <p className="panel" role="alert">
          {error === 'setup_required' ? copy.errors.setup_required : copy.errors.generic}
        </p>
      </div>
    )
  }

  const { item } = detail

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href={`/${locale}/admin/feedback`}
        className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <BackIcon className="h-4 w-4" aria-hidden="true" />
        {copy.admin.backToList}
      </Link>

      <section className="panel space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <FeedbackCategoryBadge category={item.category} locale={locale} />
          <FeedbackStatusBadge status={item.status} locale={locale} />
          <FeedbackPriorityBadge priority={item.priority} locale={locale} />
        </div>

        <h1 dir="auto" className="break-words">
          {item.subject}
        </h1>

        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span>
            <strong className="text-foreground">{copy.admin.reporter}:</strong> <bdi>{item.username}</bdi>
          </span>
          <span>
            <strong className="text-foreground">{copy.submittedAt}:</strong>{' '}
            <FormattedDate value={item.created_at} locale={locale} dateStyle="medium" timeStyle="short" />
          </span>
        </div>

        {item.page_reference && (
          <p className="text-sm text-muted-foreground break-all">
            <strong className="text-foreground">{copy.pageReference}:</strong> <bdi>{item.page_reference}</bdi>
          </p>
        )}

        <div className="rounded-xl border border-border bg-background p-4 space-y-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {copy.description}
            </h2>
            <p dir="auto" className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed">
              {item.description}
            </p>
          </div>

          {item.steps_to_reproduce && (
            <div className="border-t pt-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {copy.steps}
              </h2>
              <p dir="auto" className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed">
                {item.steps_to_reproduce}
              </p>
            </div>
          )}
        </div>

        {item.context && Object.keys(item.context).length > 0 && (
          <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 text-xs text-muted-foreground flex flex-wrap gap-x-5 gap-y-1.5">
            {item.context.page_path && (
              <span>
                <strong className="text-foreground">{copy.currentPage}:</strong>{' '}
                <bdi className="break-all" dir="ltr">{item.context.page_path}</bdi>
              </span>
            )}
            {item.context.app_version && (
              <span>
                <strong className="text-foreground">{copy.appVersion}:</strong>{' '}
                <bdi dir="ltr">v{item.context.app_version}</bdi>
              </span>
            )}
            {item.context.browser && (
              <span>
                <strong className="text-foreground">{copy.browser}:</strong>{' '}
                <bdi dir="ltr">{item.context.browser}</bdi>
              </span>
            )}
            {item.context.locale && (
              <span>
                <strong className="text-foreground">{ar ? 'اللغة' : 'Locale'}:</strong>{' '}
                <bdi dir="ltr">{item.context.locale}</bdi>
              </span>
            )}
          </div>
        )}
      </section>

      <FeedbackTriageForm initialDetail={detail} locale={locale} />
    </div>
  )
}
