import Link from 'next/link'
import { resolveLocale } from '@/lib/locale'
import { workspace, type PageProps } from '@/lib/admin/workspace'
import { language } from '@/lib/assessments/copy'
import { Unavailable } from '@/components/admin/workspace'
export default async function Assessments({ params, searchParams }: PageProps) {
  const locale = resolveLocale((await params).locale),
    t = language(locale),
    ar = locale === 'ar',
    base = '/' + locale + '/admin'
  const data = await workspace(locale, 'assessments'),
    { status, path } = await searchParams
  if (!data) return <Unavailable locale={locale} />
  const paths = data.paths
    .filter((p) => !path || path === p.id)
    .map((p) => ({
      ...p,
      modules: p.modules.filter((m) =>
        status === 'missing'
          ? m.live && !m.version
          : status === 'draft'
            ? m.changed
            : status === 'published'
              ? m.live && m.version
              : true,
      ),
    }))
    .filter((p) => p.modules.length)
  return (
    <div className="space-y-5">
      <h1>{t('Assessments', 'التقييمات')}</h1>
      <nav className="flex flex-wrap gap-2">
        {[
          ['', t('All modules', 'كل الوحدات')],
          ['draft', t('Draft changes', 'تعديلات المسودات')],
          ['missing', t('Missing assessments', 'تقييمات ناقصة')],
          ['published', t('Published', 'منشور')],
        ].map(([key, title]) => (
          <Link
            key={key}
            className="action"
            aria-current={!path && (status || '') === key ? 'page' : undefined}
            href={base + '/assessments?status=' + key}
          >
            {title}
          </Link>
        ))}
      </nav>
      {!paths.length && <p className="panel">{t('No matching modules.', 'لا توجد وحدات مطابقة.')}</p>}
      {paths.map((p) => (
        <section key={p.id} className="panel">
          <h2>{ar ? p.title_ar : p.title_en}</h2>
          {p.modules.map((m) => (
            <div key={m.id} className="row">
              <div>
                <strong>{ar ? m.title_ar : m.title_en}</strong>
                <p className="hint">
                  {m.title?.[locale]} · {m.tasks} {t('draft tasks', 'مهام بالمسودة')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!m.live && <span className="tag">{t('Module offline', 'الوحدة غير متاحة')}</span>}
                <span>{m.version ? 'v' + m.version : t('Unpublished', 'غير منشور')}</span>
                {m.changed && <span className="tag">{t('Draft', 'مسودة')}</span>}
                <Link
                  className="action text-primary"
                  prefetch={false}
                  href={base + '/curriculum/assessments/' + m.id}
                >
                  {t('Open Studio', 'فتح الاستوديو')}
                </Link>
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
