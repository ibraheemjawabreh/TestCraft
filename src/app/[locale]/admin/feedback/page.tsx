import Link from 'next/link'
import { ArrowUpRight, Inbox } from 'lucide-react'
import { resolveLocale } from '@/lib/locale'
import { requireAdmin } from '@/lib/auth/require-admin'
import { filters, type PageProps } from '@/lib/admin/workspace'
import { Pages } from '@/components/admin/workspace'
import { FilterSelect } from '@/components/admin/filter-select'
import { FormattedDate } from '@/components/ui/formatted-date'
import {
  FeedbackCategoryBadge,
  FeedbackPriorityBadge,
  FeedbackStatusBadge,
} from '@/components/feedback/feedback-badges'
import { feedbackCopy } from '@/lib/feedback/copy'
import { readAdminFeedbackList } from '@/lib/feedback/data'
import { adminFeedbackFilterSchema, FEEDBACK_CATEGORIES, FEEDBACK_PRIORITIES, FEEDBACK_STATUSES } from '@/lib/feedback/model'

export default async function AdminFeedbackPage({ params, searchParams }: PageProps) {
  const locale = resolveLocale((await params).locale)
  const ar = locale === 'ar'
  const copy = feedbackCopy(locale)
  const base = '/' + locale + '/admin/feedback'

  const [{ user }, q] = await Promise.all([requireAdmin(locale), searchParams])
  const query = filters(q, ['q', 'category', 'status', 'priority', 'date_from', 'date_to'])
  const validated = adminFeedbackFilterSchema.safeParse(query)
  if (!validated.success) {
    return <section className="panel space-y-4">
      <h1>{copy.admin.title}</h1>
      <p role="alert">{ar ? 'تحقق من خيارات البحث والتاريخ.' : 'Check your filters and dates.'}</p>
      <Link className="action" href={base}>{copy.admin.backToList}</Link>
    </section>
  }
  const data = await readAdminFeedbackList(user.id, query)

  if (!data) {
    return (
      <div className="space-y-4">
        <h1>{copy.admin.title}</h1>
        <p className="panel" role="alert">
          {copy.errors.generic}
        </p>
      </div>
    )
  }

  const { summary, rows } = data
  const summaryCards = [
    [summary.unresolved, copy.admin.summaryUnresolved, 'unresolved'],
    [summary.submitted, copy.admin.summarySubmitted, 'submitted'],
    [summary.in_review, copy.admin.summaryInReview, 'in_review'],
    [summary.in_progress, copy.admin.summaryInProgress, 'in_progress'],
    [summary.resolved, copy.statuses.resolved, 'resolved'],
    [summary.closed, copy.statuses.closed, 'closed'],
  ] as const

  const categoryOptions: Record<string, string> = {
    all: copy.admin.allCategories,
    ...Object.fromEntries(FEEDBACK_CATEGORIES.map((c) => [c, copy.categories[c].label])),
  }

  const statusOptions: Record<string, string> = {
    all: copy.admin.allStatuses,
    unresolved: copy.admin.unresolvedOnly,
    ...Object.fromEntries(FEEDBACK_STATUSES.map((s) => [s, copy.statuses[s]])),
  }

  const priorityOptions: Record<string, string> = {
    all: copy.admin.allPriorities,
    ...Object.fromEntries(FEEDBACK_PRIORITIES.map((p) => [p, copy.priorities[p]])),
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>{copy.admin.title}</h1>
          <p className="hint mt-1 max-w-3xl">{copy.admin.subtitle}</p>
        </div>
        <span className="tag text-sm">
          <Inbox className="h-4 w-4" aria-hidden="true" />
          {copy.admin.summaryUnresolved}: {summary.unresolved}
        </span>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {summaryCards.map(([count, label, statusFilter]) => (
          <Link
            key={label}
            href={base + '?status=' + statusFilter}
            className="panel block transition-colors hover:border-primary"
          >
            <strong className="text-2xl tabular-nums">{count}</strong>
            <p className="hint mt-1 text-xs">{label}</p>
          </Link>
        ))}
      </div>

      <form className="filters" key={JSON.stringify(query)}>
        <label>
          {ar ? 'بحث' : 'Search'}
          <input maxLength={160} name="q" defaultValue={query.q} placeholder={copy.admin.searchPlaceholder} />
        </label>
        <FilterSelect
          name="category"
          ar={ar}
          value={query.category}
          label={copy.category}
          options={categoryOptions}
        />
        <FilterSelect
          name="status"
          ar={ar}
          value={query.status}
          label={copy.admin.status}
          options={statusOptions}
        />
        <FilterSelect
          name="priority"
          ar={ar}
          value={query.priority}
          label={copy.admin.priority}
          options={priorityOptions}
        />
        <label>
          {copy.admin.dateFrom}
          <input name="date_from" type="date" dir="ltr" defaultValue={query.date_from} />
        </label>
        <label>
          {copy.admin.dateTo}
          <input name="date_to" type="date" dir="ltr" defaultValue={query.date_to} />
        </label>
        <button className="action">{copy.admin.apply}</button>
        <Link href={base} className="action">
          {copy.admin.reset}
        </Link>
      </form>

      <section className="panel space-y-1">
        {rows.length === 0 ? (
          <p className="hint py-6 text-center">{copy.admin.empty}</p>
        ) : (
          rows.slice(0, 20).map((row) => (
            <Link
              key={row.id}
              href={base + '/' + row.id}
              prefetch={false}
              className="row group hover:text-primary"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <FeedbackPriorityBadge priority={row.priority} locale={locale} />
                  <FeedbackStatusBadge status={row.status} locale={locale} />
                  <FeedbackCategoryBadge category={row.category} locale={locale} />
                  {row.has_public_response && (
                    <span className="tag">{copy.admin.hasPublicReply}</span>
                  )}
                </div>
                <p dir="auto" className="font-semibold text-foreground group-hover:text-primary break-words">
                  {row.subject}
                </p>
                <p className="hint text-xs flex flex-wrap gap-x-3 gap-y-1">
                  <span>
                    {copy.admin.reporter}: <bdi>{row.username}</bdi>
                  </span>
                  {row.page_reference && (
                    <span dir="auto" className="truncate max-w-xs">
                      <bdi>{row.page_reference}</bdi>
                    </span>
                  )}
                  {row.notes_count > 0 && (
                    <span>
                      {row.notes_count} {copy.admin.notesCount}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground shrink-0">
                <FormattedDate value={row.created_at} locale={locale} dateStyle="medium" timeStyle="short" />
                <ArrowUpRight size={16} className="rtl:-scale-x-100" aria-hidden="true" />
              </div>
            </Link>
          ))
        )}
      </section>

      <Pages base={base} query={query} count={rows.length} locale={locale} />
    </div>
  )
}
