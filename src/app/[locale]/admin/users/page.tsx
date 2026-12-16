import { MarkTestAccount } from '@/components/admin/mark-test-account'
import { canDesignateTestAccount, isolatedQA } from '@/lib/admin/isolated-qa'
import { testDesignationReason } from '@/lib/admin/test-account-reasons'
import { TestAccounts, type Synthetic } from '@/components/admin/test-accounts'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createServiceClient } from '@/lib/supabase/service'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { resolveLocale } from '@/lib/locale'
import { workspace, filters, type PageProps } from '@/lib/admin/workspace'
import { language } from '@/lib/assessments/copy'
import { Pages, Recent, Unavailable, roleLabel } from '@/components/admin/workspace'
import { AccessAction } from '@/components/admin/access-action'
import { FilterSelect } from '@/components/admin/filter-select'
import { FormattedDate } from '@/components/ui/formatted-date'

export default async function Directory({ params, searchParams }: PageProps) {
  const locale = resolveLocale((await params).locale),
    ar = locale === 'ar',
    t = language(locale),
    base = '/' + locale + '/admin/users'
  const q = await searchParams
  if (q.tab === 'test-accounts') {
    const { user } = await requireAdmin(locale)
    const { data, error } = await createServiceClient().rpc('qa_accounts', { p_actor: user.id, p_action: 'list' })
    if (data?.error === 'forbidden') notFound()
    if (error || !data?.accounts) return <Unavailable locale={locale} />
    return (
      <div className="space-y-5">
        <Link href={base} className="text-primary">
          {t('All users', 'جميع المستخدمين')}
        </Link>
        <TestAccounts
          local={isolatedQA()}
          canDesignate={canDesignateTestAccount()}
          history={data.history ?? []}
          accounts={data.accounts as Synthetic[]}
          locale={locale}
        />
      </div>
    )
  }
  if (q.tab === 'invitations') {
    const query = filters(q, ['tab'])
    const data = await workspace(locale, 'invitations', query)
    if (!data) return <Unavailable locale={locale} />
    const states: Record<string, string> = ar
      ? {
          sending: 'جارٍ الإرسال',
          pending: 'معلّقة',
          expired: 'منتهية',
          accepted: 'مقبولة',
          failed: 'فشل الإرسال',
          revoked: 'ملغاة',
        }
      : {}
    return (
      <div className="space-y-5">
        <Link className="text-primary" href={base}>
          {t('All users', 'جميع المستخدمين')}
        </Link>
        <h1>{t('Administrator invitations', 'دعوات المديرين')}</h1>
        <AccessAction action="invite" locale={locale} />
        <div className="panel">
          {!data.rows.length && <p>{t('No invitations.', 'لا توجد دعوات.')}</p>}
          {data.rows.slice(0, 20).map((row) => (
            <div key={row.id} className="row">
              <div>
                <bdi>{row.email}</bdi> <span className="tag">{states[row.status] || row.status}</span>
                <p className="hint">
                  {t('Expires', 'تنتهي في')}{' '}
                  <FormattedDate locale={locale} value={row.expires_at} timeStyle="short" />
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {['pending', 'failed', 'expired'].includes(row.status) && (
                  <AccessAction action="resend" locale={locale} id={row.id} label={row.email} />
                )}
                {['pending', 'failed', 'sending'].includes(row.status) && (
                  <AccessAction action="cancel" locale={locale} id={row.id} label={row.email} />
                )}
              </div>
            </div>
          ))}
        </div>
        <Pages base={base} query={query} count={data.rows.length} locale={locale} />
      </div>
    )
  }
  const query = filters(q, q.id ? ['id'] : ['role', 'q', 'status', 'sort'])
  if (q.id && !query.id) notFound()
  if (query.id) delete query.page
  const data = await workspace(locale, 'users', query)
  if (!data) return <Unavailable locale={locale} />
  const name = t('Users & Access', 'المستخدمون والصلاحيات'),
    all = t('All users', 'جميع المستخدمين'),
    admins = t('Administrators', 'المديرون')
  const labels = [
    t('Account', 'الحساب'),
    t('Role', 'الدور'),
    t('Joined', 'التسجيل'),
    t('Lessons completed', 'الدروس المكتملة'),
    t('Assessments submitted', 'التقييمات المسلّمة'),
    t('Pending tasks', 'مهام معلّقة'),
  ]
  if (query.id) {
    const p = data.rows[0]
    if (!p) notFound()
    let testAction = null
    if (data.owner) {
      if (p.role === 'owner') {
        testAction = <span className="hint">{testDesignationReason('owner', locale)}</span>
      } else if (p.role === 'admin') {
        testAction = <span className="hint">{testDesignationReason('admin', locale)}</span>
      } else if (!p.verified) {
        testAction = <span className="hint">{testDesignationReason('unverified', locale)}</span>
      } else if (p.role === 'tester' && p.email) {
        const { user } = await requireAdmin(locale)
        const db = createServiceClient()
        const list = await db.rpc('qa_accounts', { p_actor: user.id, p_action: 'list' })
        if (list.data?.accounts?.some((a: Synthetic) => a.id === p.id)) {
          testAction = (
            <Link className="action" href={base + '?tab=test-accounts'}>
              {t('Manage test account', 'إدارة حساب الاختبار')}
            </Link>
          )
        } else if (list.data?.accounts && canDesignateTestAccount()) {
          const eligible = await db.rpc('qa_accounts', { p_actor: user.id, p_action: 'lookup', p_confirmation: p.email })
          if (eligible.data?.id === p.id) {
            testAction = <MarkTestAccount account={eligible.data} locale={locale} isolated={isolatedQA()} />
          } else {
            const reason = eligible.error ? 'unavailable' : eligible.data?.reason || 'protected'
            testAction = <span className="hint">{testDesignationReason(reason, locale)}</span>
          }
        }
      }
    }
    return (
      <div className="space-y-5">
        <Link href={base} className="text-primary">
          {name}
        </Link>
        <section className="panel space-y-4">
          <h1>{p.username}</h1>
          <p>
            <bdi>{p.email}</bdi> · {roleLabel(p.role, locale)}
          </p>
          <p className="hint">
            {p.role === 'owner'
              ? t('Full administration and access management', 'إدارة كاملة وإدارة الصلاحيات')
              : p.role === 'admin'
                ? t('Curriculum, learner records and grading', 'إدارة المنهج وسجلات الطلاب والتصحيح')
                : t('Personal learning and assessment access', 'التعلّم والتقييمات الشخصية')}
          </p>
          <p>
            {labels[2]} · <FormattedDate value={p.created_at} locale={locale} /> ·{' '}
            {p.verified ? t('Email verified', 'البريد موثّق') : t('Unverified email', 'البريد غير موثّق')}
          </p>
          {data.owner && p.role !== 'owner' && (p.verified || p.role === 'admin') && (
            <div className="flex flex-wrap items-center gap-2">
            <AccessAction
              action={p.role === 'tester' ? 'promote' : 'revoke'}
              locale={locale}
              id={p.id}
              label={p.username + ' · ' + p.email}
            />
            {testAction}
            </div>
          )}
          {data.owner && p.role === 'tester' && !p.verified && (
            <p className="hint">{testDesignationReason('unverified', locale)}</p>
          )}
          {data.owner && p.role === 'owner' && testAction}
        </section>
        <div className="grid gap-3 sm:grid-cols-3">
          {[p.lessons, p.submitted, p.pending].map((v, i) => (
            <div className="panel" key={i}>
              <b className="text-2xl">{v}</b>
              <p className="hint">{labels[i + 3]}</p>
            </div>
          ))}
        </div>
        <Link className="action" href={'/' + locale + '/admin/assessment-reviews?id=' + p.id}>
          {t('Pending reviews', 'المراجعات المعلّقة')}
        </Link>
        <Recent rows={data.recent || []} locale={locale} />
        <section className="panel">
          <h2>{t('Earned achievements', 'الإنجازات المكتسبة')}</h2>
          {!data.awards?.length && <p className="hint">{t('No awards yet.', 'لا توجد إنجازات بعد.')}</p>}
          {data.awards?.map((a, i) => (
            <div key={i} className="row">
              {ar ? a.name_ar || a.name : a.name}
              <FormattedDate value={a.earned_at} locale={locale} />
            </div>
          ))}
        </section>
      </div>
    )
  }
  return (
    <div className="space-y-5">
      <h1>{name}</h1>
      <nav className="flex flex-wrap gap-2">
        <Link
          className="action"
          aria-current={!query.role || query.role === 'all' ? 'page' : undefined}
          href={base}
        >
          {all}
        </Link>
        <Link
          className="action"
          aria-current={query.role === 'admin' ? 'page' : undefined}
          href={base + '?role=admin'}
        >
          {admins}
        </Link>
        {data.owner && (
          <Link className="action" href={base + '?tab=invitations'}>
            {t('Invitations', 'الدعوات')}
          </Link>
        )}
        {data.owner && (
          <Link className="action" href={base + '?tab=test-accounts'}>
            {t('Test Accounts', 'حسابات الاختبار')}
          </Link>
        )}
      </nav>
      <form className="filters" key={JSON.stringify(query)}>
        <label>
          {t('Search', 'بحث')}
          <input name="q" defaultValue={query.q} placeholder={t('Name or email', 'الاسم أو البريد')} />
        </label>
        <FilterSelect
          name="role"
          ar={ar}
          value={query.role}
          label={labels[1]}
          options={{ all, admin: admins, tester: t('Students', 'الطلاب'), owner: t('Owner', 'المالك') }}
        />
        <FilterSelect
          name="status"
          ar={ar}
          value={query.status}
          label={t('Email status', 'حالة البريد')}
          options={{
            all: t('All emails', 'كل العناوين'),
            verified: t('Verified', 'موثّق'),
            unverified: t('Unverified', 'غير موثّق'),
          }}
        />
        <FilterSelect
          name="sort"
          ar={ar}
          value={query.sort}
          label={t('Sort', 'الترتيب')}
          options={{
            newest: t('Newest first', 'الأحدث'),
            oldest: t('Oldest first', 'الأقدم'),
            name: t('By name', 'حسب الاسم'),
          }}
        />
        <button className="action">{t('Apply', 'تطبيق')}</button>
      </form>
      {!data.rows.length ? (
        <p className="panel">{t('No matching accounts.', 'لا توجد حسابات مطابقة.')}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table>
            <thead className="hidden md:table-header-group">
              <tr>
                {labels.map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.slice(0, 20).map((p) => (
                <tr className="grid grid-cols-2 md:table-row" key={p.id}>
                  <td className="col-span-2">
                    <Link href={base + '?id=' + p.id} className="font-bold text-primary hover:underline">
                      {p.username}
                    </Link>
                    <p className="hint">
                      <bdi>{p.email}</bdi>
                    </p>
                  </td>
                  {[
                    <span key="role" className="tag">
                      {roleLabel(p.role, locale)}
                    </span>,
                    <FormattedDate key="date" value={p.created_at} locale={locale} />,
                    p.lessons,
                    p.submitted,
                    p.pending,
                  ].map((v, i) => (
                    <td key={i}>
                      <span className="hint block md:hidden">{labels[i + 1]}</span>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pages base={base} query={query} count={data.rows.length} locale={locale} />
    </div>
  )
}
