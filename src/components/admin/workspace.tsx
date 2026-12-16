import Link from 'next/link'
import { FormattedDate } from '@/components/ui/formatted-date'
import { Pagination, scoreLabel } from '@/components/assessments/summary'
import type { Locale } from '@/i18n/config'
import type { Submission, Person } from '@/lib/admin/workspace'
export function roleLabel(role: Person['role'], locale: Locale) {
  return (
    locale === 'ar'
      ? { owner: 'المالك', admin: 'مدير', tester: 'طالب' }
      : { owner: 'Owner', admin: 'Admin', tester: 'Student' }
  )[role]
}
export function Unavailable({ locale }: { locale: Locale }) {
  return (
    <p className="panel" role="alert">
      {locale === 'ar'
        ? 'تعذّر تحميل بيانات الإدارة. تحقّق من الاتصال وترحيل الإدارة 5.2.'
        : 'Admin data unavailable. Check the connection and Phase 5.2 migration.'}
    </p>
  )
}
export function Pages({
  locale,
  base,
  query,
  count,
}: {
  locale: Locale
  base: string
  query: Record<string, string>
  count: number
}) {
  const { page, ...rest } = query
  const search = new URLSearchParams(rest).toString()
  return (
    <Pagination
      locale={locale}
      href={base + (search ? '?' + search : '')}
      offset={Number(page || 0) * 20}
      more={count > 20}
    />
  )
}
export function Recent({ rows, locale }: { rows: Submission[]; locale: Locale }) {
  const ar = locale === 'ar'
  return (
    <section className="panel">
      <h2>{ar ? 'آخر التسليمات' : 'Recent submissions'}</h2>
      {!rows.length && <p className="hint mt-3">{ar ? 'لا توجد تسليمات بعد.' : 'No submissions yet.'}</p>}
      {rows.map((r) => (
        <Link
          key={r.id}
          prefetch={false}
          className="row hover:text-primary"
          href={'/' + locale + '/admin/assessment-reviews/' + r.id}
        >
          <div>
            <strong>
              {r.context.module[locale]} · {r.title[locale]}
            </strong>{' '}
            <span className="tag">v{r.version}</span>
            <div className="hint">
              <bdi>{r.student}</bdi> · <FormattedDate locale={locale} value={r.submitted_at} timeStyle="short" />
            </div>
          </div>
          <div>
            <bdi>{scoreLabel(r, locale)}</bdi>
            <p className="hint">
              {r.latest && (ar ? 'الأحدث · ' : 'Latest · ')}
              {ar ? 'أفضل نتيجة نهائية' : 'Best final'} {r.best === null ? '—' : Number(r.best.toFixed(1)) + '%'}
            </p>
          </div>
        </Link>
      ))}
    </section>
  )
}
