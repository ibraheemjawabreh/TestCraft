'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { language } from '@/lib/assessments/copy'
import { testDesignationReason } from '@/lib/admin/test-account-reasons'
import type { Locale } from '@/i18n/config'

export type Synthetic = { id: string; name: string; email: string }
type Operation = 'reset' | 'delete'
type Preview = { ticket: string; counts: Record<string, number>; email: string }
const labels: Record<string, string> = {
  accounts: 'الحسابات',
  completed_lessons: 'الدروس المكتملة',
  lesson_progress: 'تقدّم الدروس',
  module_progress: 'تقدّم الوحدات',
  learning_path_progress: 'تقدّم المسارات',
  activity_attempts: 'محاولات الأنشطة',
  assessment_attempts: 'محاولات التقييم',
  assessment_outcomes: 'إجابات التقييم',
  assessment_review_events: 'مراجعات التقييم',
  user_badges: 'الإنجازات المكتسبة',
  practical_lab_events: 'أحداث المختبر',
  practical_lab_sessions: 'جلسات المختبر',
  challenge_progress: 'تقدّم التحديات',
  challenge_attempts: 'محاولات التحديات',
  bug_reports: 'تقارير الأخطاء',
  ai_evaluations: 'تقييمات التقارير',
  xp_transactions: 'سجل النقاط القديم',
  auth_users: 'حساب الدخول',
  profiles: 'الملف الشخصي',
  sessions: 'جلسات الدخول',
  refresh_tokens: 'رموز التجديد',
  identities: 'الهويات',
  flow_state: 'حالات تسجيل الدخول',
  oauth_authorizations: 'تفويضات التطبيقات',
  oauth_consents: 'موافقات التطبيقات',
  webauthn_credentials: 'مفاتيح المرور',
  webauthn_challenges: 'طلبات مفاتيح المرور',
  mfa_recovery_code_sets: 'مجموعات رموز الاسترداد',
  mfa_amr_claims: 'سجلات طرق الدخول',
  mfa_challenges: 'طلبات التحقّق',
  mfa_factors: 'عوامل التحقّق',
  one_time_tokens: 'رموز مؤقتة',
}
type EventRow = {
  actor: string
  target: string
  action: string
  outcome: string
  happened_at: string
  record_counts: Record<string, number>
}
type Details = {
  counts: Record<string, number>
  lessons: { title: string; ar: string; status: string }[]
  attempts: { id: string; version: number; score: number; total: number; pending: number }[]
}
export function TestAccounts({
  accounts,
  locale,
  local,
  canDesignate = local,
  history,
}: {
  accounts: Synthetic[]
  locale: Locale
  local: boolean
  canDesignate?: boolean
  history: EventRow[]
}) {
  const t = language(locale),
    router = useRouter()
  const [choice, setChoice] = useState<{ account: Synthetic; operation: Operation }>()
  const [preview, setPreview] = useState<Preview>(),
    [typed, setTyped] = useState(''),
    [busy, setBusy] = useState(false)
  const [error, setError] = useState(''),
    [success, setSuccess] = useState('')
  const title = {
    reset: t('Reset learning progress', 'تصفير تقدّم التعلّم'),
    delete: t('Delete test account', 'حذف حساب الاختبار'),
  }
  const phrase = choice && preview ? choice.operation.toUpperCase() : ''
  const [mode, setMode] = useState<'create' | 'lookup' | 'records'>()
  const [candidate, setCandidate] = useState<Synthetic>()
  const [details, setDetails] = useState<Details>()
  const [value, setValue] = useState('')
  function open(next: typeof mode, account?: Synthetic) {
    setCandidate(account)
    setMode(next)
    setDetails(undefined)
    setValue('')
    setError('')
    setSuccess('')
  }
  async function manage(action: 'create' | 'lookup' | 'designate' | 'records', account = candidate) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const payload =
        action === 'create'
          ? { password: value }
          : action === 'lookup'
            ? { email: value.trim() }
            : action === 'records'
              ? { id: account?.id }
              : { id: account?.id, email: account?.email, confirmation: value }
      const result = await fetch('/api/admin/test-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload }),
      })
      const data = await result.json()
      if (!result.ok) {
        setError(
          data.error === 'incomplete'
            ? t(
                'Login created without designation. Look up its ID in Users.',
                'أُنشئ حساب الدخول دون تعيينه. راجع معرّفه في المستخدمين.',
              ) +
                ' ' +
                data.id
            : data.reason
              ? testDesignationReason(data.reason, locale)
              : t(
                  'Account unavailable or ineligible. Check the details and permissions.',
                  'الحساب غير متاح أو غير مؤهل. راجع البيانات والصلاحيات.',
                ),
        )
      } else if (action === 'lookup') {
        setCandidate(data)
        setValue('')
      } else if (action === 'records') setDetails(data)
      else if (data.ok) {
        open(undefined)
        setSuccess(t('Test account added.', 'أُضيف حساب الاختبار.'))
        router.refresh()
      }
    } catch {
      setError(t('Refresh and check before retrying.', 'حدّث الصفحة وتحقّق قبل إعادة المحاولة.'))
    } finally {
      setBusy(false)
    }
  }
  function totals(counts: Record<string, number>) {
    return (
      <dl className="divide-y text-sm">
        {Object.entries(counts).map(([key, n]) => (
          <div className="flex justify-between gap-3 py-1" key={key}>
            <dt>{locale === 'ar' ? labels[key] || key : key.replaceAll('_', ' ')}</dt>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>
    )
  }
  async function request(account: Synthetic, operation: Operation, execute = false) {
    if (busy) return
    setBusy(true)
    setError('')
    setSuccess('')
    if (!execute) {
      setChoice({ account, operation })
      setTyped('')
      setPreview(undefined)
    }
    try {
      const res = await fetch('/api/admin/test-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: account.id,
          operation,
          ...(execute
            ? { action: 'execute', ticket: preview?.ticket, confirmation: typed }
            : { action: 'preview' }),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setPreview(undefined)
        setError(
          data.error === 'rollback'
            ? t(
                'Deletion or reset rolled back. Review dependencies, then preview again.',
                'تراجعت العملية. راجع الارتباطات ثم افتح معاينة جديدة.',
              )
            : data.error === 'unverified'
              ? t(
                  'Result unknown. Refresh and inspect history.',
                  'النتيجة غير مؤكدة. حدّث الصفحة وراجع السجل.',
                )
              : data.error === 'busy'
                ? t(
                    'Deletion pending. Check history or retry after 90 seconds.',
                    'الحذف قيد التنفيذ. راجع السجل أو أعد المحاولة بعد 90 ثانية.',
                  )
                : data.error === 'storage'
                  ? t(
                      'Storage ownership blocks deletion. Review files and active uploads first.',
                      'الحساب يملك ملفات أو عمليات رفع. راجعها قبل الحذف.',
                    )
                  : data.error === 'shared'
                    ? t('Shared records prevent this operation.', 'ارتباط بسجلات أخرى يمنع العملية.')
                    : data.error === 'stale'
                      ? t(
                          'Preview expired or changed. Open a new preview.',
                          'انتهت المعاينة أو تغيّرت البيانات. افتح معاينة جديدة.',
                        )
                      : t(
                          'Operation blocked. Check permissions and dependencies.',
                          'تعذّر التنفيذ. راجع الصلاحيات والارتباطات.',
                        ),
        )
      } else if (!execute) setPreview(data)
      else if (data.ok) {
        setSuccess(
          operation === 'delete'
            ? t('Test account deleted.', 'حُذف الحساب التجريبي.')
            : t(
                'Progress reset. Reload the learner’s open tabs.',
                'تم تصفير التقدّم. حدّث صفحات الطالب المفتوحة.',
              ),
        )
        setChoice(undefined)
        router.refresh()
      }
    } catch {
      setPreview(undefined)
      setError(
        t(
          'Connection interrupted. Refresh and verify before retrying.',
          'انقطع الاتصال. حدّث الصفحة وتحقّق قبل إعادة المحاولة.',
        ),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel">
      <h1>{t('Test Accounts', 'حسابات الاختبار')}</h1>
      <p className="hint my-3">
        {t(
          'Only explicitly designated synthetic learners appear here.',
          'تظهر هنا فقط الحسابات الاصطناعية المعيّنة من الخادم.',
        )}
      </p>
      {(local || canDesignate) && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {local && <Button onClick={() => open('create')}>{t('Create test account', 'إنشاء حساب اختبار')}</Button>}
          {canDesignate && (
            <Button variant={local ? 'outline' : 'default'} onClick={() => open('lookup')}>
              {t('Designate existing account', 'تعيين حساب موجود')}
            </Button>
          )}
          {local && <span className="hint">{t('Local QA only', 'بيئة الاختبار المحلية فقط')}</span>}
        </div>
      )}
      {success && <p role="status">{success}</p>}
      {!accounts.length && <p>{t('No test accounts.', 'لا توجد حسابات اختبار.')}</p>}
      {accounts.map((a) => (
        <div className="row" key={a.id}>
          <div className="min-w-0 break-all">
            <strong>{a.name}</strong>
            <p>
              <bdi>{a.email}</bdi>
            </p>
            <bdi className="hint">{a.id}</bdi>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                open('records', a)
                void manage('records', a)
              }}
            >
              {t('View records', 'عرض السجل التعليمي')}
            </Button>
            {(['reset', 'delete'] as const).map((op) => (
              <Button
                key={op}
                disabled={busy}
                variant="outline"
                className={op === 'delete' ? 'text-destructive' : ''}
                onClick={() => request(a, op)}
              >
                {title[op]}
              </Button>
            ))}
          </div>
        </div>
      ))}
      <h2 className="mt-6 mb-2 font-semibold">{t('Recent activity · last 50 events', 'آخر 50 عملية')}</h2>
      {history.map((e, i) => (
        <details key={i} className="border-t py-3 text-sm">
          <summary className="cursor-pointer break-words">
            {
              (
                {
                  'qa-create': t('Created', 'إنشاء'),
                  'qa-designate': t('Designation', 'تعيين'),
                  'qa-reserved': t('Deletion requested', 'طلب حذف'),
                  'qa-execute-delete': title.delete,
                  'qa-execute-reset': title.reset,
                } as Record<string, string>
              )[e.action]
            }{' '}
            · {e.outcome === 'ok' ? t('Success', 'نجاح') : t('Blocked', 'لم تنجح') + ' (' + e.outcome + ')'} ·{' '}
            <bdi>{new Date(e.happened_at).toISOString().slice(0, 19).replace('T', ' ')} UTC</bdi>
          </summary>
          <p className="break-all">
            {t('Account', 'الحساب')} <bdi>{e.target}</bdi>
          </p>
          <p className="break-all">
            {t('Owner', 'المالك')} <bdi>{e.actor}</bdi>
          </p>
          {totals(e.record_counts)}
        </details>
      ))}
      <Dialog
        open={!!mode}
        onOpenChange={(v) => {
          if (!v && !busy) open(undefined)
        }}
      >
        <DialogContent
          className="max-h-[90dvh] w-[94vw] overflow-y-auto rounded-xl"
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
        >
          <DialogTitle className="px-5">
            {mode === 'create'
              ? t('Create test account', 'إنشاء حساب اختبار')
              : mode === 'lookup'
                ? t('Designate existing account', 'تعيين حساب موجود')
                : t('Learning records', 'السجل التعليمي')}
          </DialogTitle>
          <DialogDescription className="break-all">
            {candidate ? (
              <>
                {candidate.name} · <bdi>{candidate.email}</bdi>
                <br />
                <bdi>{candidate.id}</bdi>
              </>
            ) : mode === 'create' ? (
              t(
                'Create a verified synthetic login locally. Use a unique test password.',
                'إنشاء حساب اصطناعي مؤكد محليًا. استخدم كلمة مرور مخصّصة للاختبار.',
              )
            ) : local ? (
              t('Find a verified local learner by exact email.', 'ابحث بالبريد الكامل عن طالب محلي مؤكّد.')
            ) : (
              t(
                'Find a verified email-registered learner by exact email.',
                'ابحث بالبريد الكامل عن حساب طالب مؤكّد مسجّل بالبريد الإلكتروني.',
              )
            )}
          </DialogDescription>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          {busy && <p role="status">{t('Working…', 'جارٍ التنفيذ…')}</p>}
          {mode === 'records' ? (
            details && (
              <>
                {totals(details.counts)}
                <h3>{t('Lessons', 'الدروس')}</h3>
                {details.lessons.map((l, i) => (
                  <p key={i}>
                    {locale === 'ar' ? l.ar : l.title} ·{' '}
                    {l.status === 'completed' ? t('Completed', 'مكتمل') : t('In progress', 'قيد التقدم')}
                  </p>
                ))}
                <h3>{t('Assessments', 'التقييمات')}</h3>
                {details.attempts.map((a) => (
                  <p key={a.id} className="break-all">
                    <bdi>{a.id}</bdi> · v{a.version} ·{' '}
                    <bdi>
                      {a.score}/{a.total}
                    </bdi>{' '}
                    · {t('Pending', 'بانتظار المراجعة')} {a.pending}
                  </p>
                ))}
              </>
            )
          ) : (
            <>
              {candidate && !local && (
                <strong className="text-destructive">
                  {t('This account is in the live database.', 'هذا الحساب على قاعدة البيانات الحية.')}
                </strong>
              )}
              {candidate && (
                <p className="text-destructive">
                  {t(
                    'Only approve a dedicated QA identity. Designation enables irreversible reset and deletion.',
                    'وافق فقط على حساب مخصّص للاختبار. التعيين يسمح بالتصفير والحذف النهائي.',
                  )}
                </p>
              )}
              <label>
                {mode === 'create' ? (
                  t('Password (12+ characters)', 'كلمة المرور (12 حرفًا على الأقل)')
                ) : candidate ? (
                  <>
                    {t('Type to approve', 'اكتب للموافقة')}{' '}
                    <bdi className="block font-mono font-semibold">TEST</bdi>
                  </>
                ) : (
                  t('Email', 'البريد الإلكتروني')
                )}
                <Input
                  type={mode === 'create' ? 'password' : 'text'}
                  autoComplete="off"
                  dir="ltr"
                  disabled={busy}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </label>
              <Button
                disabled={
                  busy ||
                  (mode === 'create'
                    ? value.length < 12
                    : candidate
                      ? value !== 'TEST'
                      : !value.trim())
                }
                onClick={() => manage(mode === 'create' ? 'create' : candidate ? 'designate' : 'lookup')}
              >
                {mode === 'create'
                  ? t('Create', 'إنشاء')
                  : candidate
                    ? t('Approve designation', 'تأكيد التعيين')
                    : t('Find learner', 'بحث')}
              </Button>
            </>
          )}
          <Button variant="outline" disabled={busy} onClick={() => open(undefined)}>
            {t('Close', 'إغلاق')}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!choice}
        onOpenChange={(open) => {
          if (!busy && !open) setChoice(undefined)
        }}
      >
        {choice && (
          <DialogContent
            className="max-h-[90dvh] w-[94vw] overflow-y-auto rounded-xl"
            dir={locale === 'ar' ? 'rtl' : 'ltr'}
          >
            <DialogTitle className="px-5">{title[choice.operation]}</DialogTitle>
            <DialogDescription>
              {choice.operation === 'delete'
                ? t(
                    'Permanently removes the login, profile and learner data.',
                    'حذف نهائي لحساب الدخول والملف وبيانات التعلّم.',
                  )
                : t(
                    'Keeps the login, profile and role. Permanently clears learner records.',
                    'يبقى حساب الدخول والملف والدور. تُمسح بيانات التعلّم نهائيًا.',
                  )}{' '}
              <strong>{choice.account.name}</strong> · <bdi className="break-all">{choice.account.email}</bdi>
            </DialogDescription>
            {busy && <p role="status">{t('Working…', 'جارٍ التنفيذ…')}</p>}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            {preview && (
              <>
                <dl className="divide-y text-sm">
                  {Object.entries(preview.counts).map(([key, n]) => (
                    <div className="flex justify-between gap-3 py-1" key={key}>
                      <dt>{locale === 'ar' ? labels[key] || key : key.replaceAll('_', ' ')}</dt>
                      <dd>{n}</dd>
                    </div>
                  ))}
                </dl>
                <label>
                  {t('Type to confirm', 'اكتب للتأكيد')}{' '}
                  <bdi className="block break-all font-mono">{phrase}</bdi>
                  <Input
                    dir="ltr"
                    autoComplete="off"
                    disabled={busy}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                  />
                </label>
                <Button
                  variant="destructive"
                  disabled={busy || typed !== phrase}
                  onClick={() => request(choice.account, choice.operation, true)}
                >
                  {t('Confirm', 'تأكيد')}
                </Button>
              </>
            )}
            <Button variant="outline" disabled={busy} onClick={() => setChoice(undefined)}>
              {t('Cancel', 'إلغاء')}
            </Button>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
