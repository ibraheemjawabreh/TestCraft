import Link from 'next/link'
import {
  ArrowUpRight,
  BookOpen,
  Users,
  ClipboardCheck,
  Layers,
  UserPlus,
  FileCheck2,
  Inbox,
  CheckCircle2,
  MessageSquareWarning,
} from 'lucide-react'
import { resolveLocale } from '@/lib/locale'
import { requireAdmin } from '@/lib/auth/require-admin'
import { workspace, type PageProps } from '@/lib/admin/workspace'
import { readAdminFeedbackSummary } from '@/lib/feedback/data'
import { language } from '@/lib/assessments/copy'
import { Recent, Unavailable } from '@/components/admin/workspace'
export default async function Dashboard({ params }: PageProps) {
  const locale = resolveLocale((await params).locale),
    t = language(locale),
    base = '/' + locale + '/admin/'
  const [data, feedbackSummary] = await Promise.all([
    workspace(locale, 'dashboard'),
    requireAdmin(locale).then(({ user }) => readAdminFeedbackSummary(user.id)),
  ])
  if (!data) return <Unavailable locale={locale} />
  const unresolvedFeedback = feedbackSummary?.unresolved ?? 0
  const { paths, attempts, participants, assessed, participation, pending, finalized, learners } = data
  const units = paths.flatMap((p) => p.modules),
    live = units.filter((m) => m.live)
  const missing = live.filter((m) => !m.version).length
  const unpublished =
    paths.filter((p) => !p.is_active).length +
    units.filter((m) => !m.published).length +
    units.reduce((n, m) => n + m.drafts, 0)
  const items = [
    [pending, t('Manual tasks to grade', 'مهام بانتظار التصحيح'), 'assessment-reviews'],
    [
      missing,
      t('Published modules without an assessment', 'وحدات منشورة دون تقييم'),
      'assessments?status=missing',
    ],
    [
      units.filter((m) => m.changed).length,
      t('Assessment drafts', 'مسودات التقييمات'),
      'assessments?status=draft',
    ],
    [unpublished, t('Unpublished curriculum items', 'عناصر منهج غير منشورة'), 'curriculum?status=draft'],
    [data.invites, t('Pending invitations', 'دعوات معلّقة'), 'users?tab=invitations'],
  ] as const
  const metrics = [
    [Users, learners, t('Registered learners', 'الطلاب المسجلون')],
    [Layers, paths.filter((p) => p.is_active).length, t('Published paths', 'المسارات المنشورة')],
    [BookOpen, live.reduce((n, m) => n + m.lessons, 0), t('Published lessons', 'الدروس المنشورة')],
    [ClipboardCheck, live.length - missing, t('Published assessments', 'التقييمات المنشورة')],
  ] as const
  const links = [
    [BookOpen, t('Manage learning paths', 'إدارة مسارات التعلّم'), 'curriculum'],
    [ClipboardCheck, t('Assessment Studio', 'استوديو التقييمات'), 'assessments'],
    [FileCheck2, t('Review assessments', 'مراجعة التقييمات'), 'assessment-reviews'],
    [MessageSquareWarning, t('User feedback', 'ملاحظات المستخدمين'), 'feedback'],
    [Users, t('Manage users', 'إدارة المستخدمين'), 'users'],
    [UserPlus, t('Invite administrator', 'دعوة مدير'), 'users?tab=invitations'],
  ] as const
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>{t('Dashboard', 'لوحة الإدارة')}</h1>
          <p className="hint mt-1">
            {t('Learning content, submissions and reviews', 'محتوى التعلّم وتسليمات الطلاب والمراجعات')}
          </p>
        </div>
        <Link
          href={base + 'assessment-reviews'}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
        >
          <Inbox size={17} />
          {t('Review queue', 'مراجعات التقييمات')} · {pending}
        </Link>
      </header>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(([Icon, value, title]) => (
          <div key={title} className="panel">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-3xl tabular-nums">{value}</strong>
              <Icon className="size-9 rounded-xl bg-primary/10 p-2 text-primary" />
            </div>
            <p className="hint mt-2">{title}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="panel">
          <h2 className="mb-2">{t('Needs attention', 'بحاجة إلى متابعة')}</h2>
          {items.every(([count]) => !count) && (
            <p className="hint flex gap-2 py-4">
              <CheckCircle2 size={18} />
              {t('All caught up', 'لا توجد مهام معلّقة')}
            </p>
          )}
          {items.map(([count, label, href]) =>
            count ? (
              <Link key={label} className="row hover:text-primary" href={base + href}>
                <span className="flex items-center gap-3">
                  <b className="tag">{count}</b>
                  {label}
                </span>
                <ArrowUpRight size={16} className="rtl:-scale-x-100" />
              </Link>
            ) : null,
          )}
        </section>
        <section className="panel">
          <h2 className="mb-3">{t('Quick actions', 'إجراءات سريعة')}</h2>
          <div className="flex flex-wrap gap-2">
            {links.slice(0, data.owner ? 5 : 4).map(([Icon, title, href]) => (
              <Link key={href} className="action" href={base + href}>
                <Icon className="text-primary" size={16} />
                {title}
              </Link>
            ))}
          </div>
        </section>
      </div>
      <section className="panel">
        <h2>{t('Curriculum overview', 'نظرة على المنهج')}</h2>
        {!paths.length && <p className="hint">{t('No paths yet.', 'لا توجد مسارات بعد.')}</p>}
        {paths.map((p) => {
          const modules = p.modules.filter((m) => m.live),
            gaps = modules.filter((m) => !m.version).length
          const drafts = p.modules.reduce((n, m) => n + m.drafts + Number(!m.published) + Number(m.changed), 0)
          return (
            <div className="row" key={p.id}>
              <div className="min-w-[35%]">
                <Link
                  className="font-semibold hover:underline"
                  href={base + 'curriculum?q=' + encodeURIComponent(p.slug)}
                >
                  {locale === 'ar' ? p.title_ar : p.title_en}
                </Link>
                <p className="hint">
                  {modules.length} {t('published modules', 'وحدات منشورة')} ·{' '}
                  {modules.reduce((n, m) => n + m.lessons, 0)} {t('lessons', 'دروس')} · {modules.length - gaps}{' '}
                  {t('assessments', 'تقييمات')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!p.is_active && <span className="tag">{t('Inactive', 'غير نشط')}</span>}
                {drafts > 0 && (
                  <span className="tag">
                    {drafts} {t('unpublished items', 'عناصر غير منشورة')}
                  </span>
                )}
                <Link
                  className="text-primary hover:underline"
                  href={base + 'assessments?path=' + p.id + (gaps ? '&status=missing' : '')}
                >
                  {gaps
                    ? gaps + ' ' + t('missing assessments', 'تقييمات ناقصة')
                    : t('View assessments', 'عرض التقييمات')}
                </Link>
              </div>
            </div>
          )
        })}
      </section>
      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>{t('Assessment activity', 'نشاط التقييمات')}</h2>
          {feedbackSummary !== null && (
            <Link href={base + 'feedback?status=unresolved'} className="tag hover:underline">
              <MessageSquareWarning size={14} aria-hidden="true" />
              {t('Unresolved feedback', 'ملاحظات غير محلولة')}: {unresolvedFeedback}
            </Link>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {[
            [participants, t('Participants', 'المشاركون')],
            [assessed, t('Distinct assessments', 'تقييمات مختلفة')],
            [participation, t('Learner–assessment pairs', 'مشاركات فريدة')],
            [attempts, t('All attempts', 'جميع المحاولات')],
            [finalized, t('Final results', 'نتائج نهائية')],
            [pending, t('Pending tasks', 'مهام معلّقة')],
          ].map(([value, title]) => (
            <div key={title} className="border-s-2 border-primary/40 ps-3">
              <b className="text-2xl">{value}</b>
              <p className="hint">{title}</p>
            </div>
          ))}
        </div>
      </section>
      <Recent rows={data.recent} locale={locale} />
    </div>
  )
}
