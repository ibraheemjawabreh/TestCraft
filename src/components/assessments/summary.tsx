import Link from 'next/link'
import { FormattedDate } from '@/components/ui/formatted-date'
import { language, taskName } from '@/lib/assessments/copy'
import type { Locale } from '@/i18n/config'
import type { Attempt, Result } from '@/lib/assessments/data'
import type { Answer, Task } from '@/lib/assessments/model'

export function scoreLabel(attempt: Attempt, locale: Locale) {
  const t = language(locale)
  return attempt.earned + '/' + attempt.total + ' · ' + (attempt.pending ? t('Provisional', 'درجة أولية') : t('Final', 'درجة نهائية'))
}

export function History({ rows, locale, href, offset, admin = false }: {
  rows: Attempt[]; locale: Locale; href: string; offset: number; admin?: boolean
}) {
  const t = language(locale)
  const prefix = '/' + locale + (admin ? '/admin/assessment-reviews/' : '/academy/assessments/results/')
  return <section className="space-y-3 rounded-xl border bg-card p-4">
    <h2 className="font-heading text-lg font-semibold">{t('Attempt history', 'سجل المحاولات')}</h2>
    {!rows.length && <p className="text-muted-foreground">{t('No submissions on this page.', 'لا توجد تسليمات في هذه الصفحة.')}</p>}
    <ul className="divide-y">{rows.slice(0, 20).map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <Link prefetch={false} href={prefix + row.id} className="text-primary underline">
        {t('Review answers', 'راجع الإجابات')} · <FormattedDate value={row.submitted_at} locale={locale} fallback="—" dateStyle="medium" timeStyle="short" />
      </Link>
      <span>{row.student && <bdi>{row.student} · </bdi>}{t('Version', 'النسخة')} {row.version} · {scoreLabel(row, locale)}</span>
    </li>)}</ul>
    <Pagination locale={locale} href={href} offset={offset} more={rows.length > 20} />
  </section>
}

export function Pagination({ locale, href, offset, more }: { locale: Locale; href: string; offset: number; more: boolean }) {
  const t = language(locale)
  const page = offset / 20
  const prefix = href + (href.includes('?') ? '&' : '?') + 'page='
  return (page > 0 || more) && <nav className="flex gap-3 text-sm text-primary" aria-label={t('Pagination', 'التنقل بين الصفحات')}>
    {page > 0 && <Link prefetch={false} href={prefix + (page - 1)} className="underline">{t('Previous page', 'الصفحة السابقة')}</Link>}
    {more && <Link prefetch={false} href={prefix + (page + 1)} className="underline">{t('Next page', 'الصفحة التالية')}</Link>}
  </nav>
}

function showAnswer(task: Task, answer: Answer | null | undefined, locale: Locale) {
  const t = language(locale)
  const label = (id: string) => [...task.options, ...task.targets].find(option => option.id === id)?.text[locale] ?? id
  if (answer == null || answer === '') return t('Unanswered', 'بلا إجابة')
  if (Array.isArray(answer)) return answer.map((id, i) => {
    const text = label(id) || '—'
    return (task.kind === 'matching' || task.kind === 'categorization') ? (task.options[i]?.text[locale] ?? '') + ' → ' + text : text
  }).join('\n')
  if (typeof answer === 'object') return (answer.status ? 'HTTP ' + answer.status + ' · ' + answer.input + '\n' : '') + answer.notes
  if (task.kind === 'boolean') return answer === 'true' ? t('True', 'صح') : t('False', 'خطأ')
  return label(answer)
}

const observations: Record<string, [string, string]> = {
  'blank-email': ['Submit an empty email → HTTP 422', 'أرسل بريدًا فارغًا ← HTTP 422'],
  'valid-email': ['Submit a valid email → HTTP 201', 'أرسل بريدًا صالحًا ← HTTP 201'],
  'product-found': ['Look up product ID 42 → HTTP 200', 'ابحث عن المنتج 42 ← HTTP 200'],
  'product-missing': ['Look up a different numeric ID → HTTP 404', 'ابحث عن معرّف رقمي مختلف ← HTTP 404'],
  'invalid-product': ['Send a malformed product ID → HTTP 400', 'أرسل معرّف منتج غير صالح ← HTTP 400'],
}

export function ResultSummary({ result, locale, admin = false }: { result: Result; locale: Locale; admin?: boolean }) {
  const t = language(locale)
  const { attempt, sheet, context, outcomes } = result
  const byTask = new Map(outcomes.map(row => [row.task_id, row]))
  return <div className="space-y-4">
    <header className="academy-page-heading space-y-2 rounded-xl p-5">
      <p>{context.path[locale]} · {context.module[locale]}</p>
      <h1 className="font-heading text-2xl font-bold">{sheet.title[locale]}</h1>
      <p>{t('Version', 'النسخة')} {attempt.version} · {scoreLabel(attempt, locale)}</p>
      {!!attempt.pending && <p className="text-sm text-muted-foreground">{attempt.pending} {t('tasks still pending review. The score can change.', 'مهام تنتظر المراجعة. قد تتغيّر الدرجة.')}</p>}
    </header>
    {sheet.tasks.map((task, index) => {
      const outcome = byTask.get(task.id)
      if (!outcome) return null
      const correct = task.check ? observations[task.check]?.[locale === 'ar' ? 1 : 0] :
        showAnswer(task, task.kind === 'boolean' ? task.correct[0] : task.correct, locale)
      return <article key={task.id} className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">{index + 1}. {taskName(task.kind, locale)} · {
          outcome.state === 'pending' ? t('Pending review', 'قيد المراجعة') : outcome.points + '/' + outcome.max_points
        }</h2>
        <p className="whitespace-pre-wrap break-words">{task.prompt[locale]}</p>
        <dl className="grid gap-3 text-sm">
          <div><dt className="font-semibold">{t('Your answer', 'الإجابة المقدّمة')}</dt>
            <dd className="whitespace-pre-wrap break-words" dir="auto">{showAnswer(task, outcome.answer, locale)}</dd></div>
          {!task.manual && <div><dt className="font-semibold">{t('Correct answer and explanation', 'الإجابة الصحيحة والشرح')}</dt>
            <dd className="whitespace-pre-wrap break-words">{correct}{'\n'}{task.explanation[locale]}</dd></div>}
          {outcome.feedback && <div><dt className="font-semibold">{t('Reviewer feedback', 'ملاحظات المراجع')}</dt>
            <dd className="whitespace-pre-wrap break-words" dir="auto">{outcome.feedback}</dd></div>}
          {admin && task.manual && <div><dt className="font-semibold">{t('Private rubric', 'معايير التصحيح الخاصة')}</dt>
            <dd className="whitespace-pre-wrap break-words">{task.rubric[locale]}</dd></div>}
        </dl>
      </article>
    })}
  </div>
}

