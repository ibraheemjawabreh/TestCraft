import Link from 'next/link'
import { Award } from 'lucide-react'
import { resolveLocale } from '@/lib/locale'
import { workspace, filters, type PageProps } from '@/lib/admin/workspace'
import { language } from '@/lib/assessments/copy'
import { Pages, Unavailable } from '@/components/admin/workspace'
import { FormattedDate } from '@/components/ui/formatted-date'
export default async function Achievements({ params, searchParams }: PageProps) {
  const locale = resolveLocale((await params).locale),
    t = language(locale),
    ar = locale === 'ar',
    base = '/' + locale + '/admin/achievements'
  const query = filters(await searchParams, ['id', 'status']),
    archive = query.status === 'archive'
  const data = await workspace(locale, 'achievements', query)
  if (!data) return <Unavailable locale={locale} />
  const defs = data.definitions.filter((d) => d.archived === archive)
  return (
    <div className="space-y-5">
      <h1>{t('Achievements', 'الإنجازات')}</h1>
      <nav className="flex gap-3">
        <Link className="action" aria-current={!archive ? 'page' : undefined} href={base}>
          {t('Active', 'النشطة')}
        </Link>
        <Link className="action" aria-current={archive ? 'page' : undefined} href={base + '?status=archive'}>
          {t('Archived', 'المؤرشفة')}
        </Link>
      </nav>
      <div className="grid gap-4 md:grid-cols-2">
        {defs.map((d) => (
          <section key={d.id} className="panel space-y-3">
            <h2 className="flex items-center gap-2">
              <Award size={20} className="shrink-0 text-primary" />
              {ar ? d.name_ar || d.name : d.name}
            </h2>
            <p className="hint">{ar ? d.description_ar || d.description : d.description}</p>
            <details className="text-sm">
              <summary className="cursor-pointer">{ar ? 'English' : 'العربية'}</summary>
              <p dir={ar ? 'ltr' : 'rtl'}>
                {ar ? d.name : d.name_ar} · {ar ? d.description : d.description_ar}
              </p>
            </details>
            <Link
              className="tag"
              href={base + '?status=' + (archive ? 'archive' : 'active') + '&id=' + d.id + '#history'}
            >
              {d.earned} {t('earned · view history', 'حصلوا عليه · عرض السجل')}
            </Link>
          </section>
        ))}
      </div>
      {!defs.length && <p>{t('No definitions.', 'لا توجد تعريفات.')}</p>}
      <section id="history" className="panel scroll-mt-24">
        <h2>{t('Award history', 'سجل المنح')}</h2>
        {!data.rows.length && <p className="hint">{t('No awards yet.', 'لا توجد منح بعد.')}</p>}
        {data.rows.slice(0, 20).map((r, i) => (
          <div key={i} className="row">
            <Link className="text-primary" href={'/' + locale + '/admin/users?id=' + r.user_id}>
              {r.username}
            </Link>
            {ar ? r.name_ar || r.name : r.name}
            <FormattedDate value={r.earned_at} locale={locale} />
          </div>
        ))}
        <Pages locale={locale} count={data.rows.length} base={base} query={query} />
      </section>
    </div>
  )
}
