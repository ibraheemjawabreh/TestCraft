'use client'

import { useState } from 'react'
import { choice, fixture, paired, written, type Answer, type PublicTask } from '@/lib/assessments/model'
import { language } from '@/lib/assessments/copy'
import type { Locale } from '@/i18n/config'

export const field = 'w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring'
export const action = 'inline-flex min-h-10 items-center justify-center rounded-md border border-input px-3 py-2 text-sm font-semibold text-primary hover:bg-accent disabled:opacity-50'
export const primary = 'inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50'

export function TaskInput({ task, value, onChange, locale }: {
  task: PublicTask; value?: Answer; onChange: (answer: Answer) => void; locale: Locale
}) {
  const t = language(locale)
  const { kind, options, targets, id } = task
  const list = Array.isArray(value) ? value : []
  if (choice.has(kind) || kind === 'boolean') {
    const multiple = kind === 'multiple'
    const items = kind === 'boolean' ? [
      { id: 'true', text: { en: 'True', ar: 'صح' } }, { id: 'false', text: { en: 'False', ar: 'خطأ' } },
    ] : options
    return <div className="grid gap-2">{items.map(option => (
      <label key={option.id} className="flex cursor-pointer items-center gap-3 rounded-md border bg-card p-3">
        <input name={id} type={multiple ? 'checkbox' : 'radio'} className="size-4 shrink-0 accent-primary"
          checked={multiple ? list.includes(option.id) : value === option.id}
          onChange={event => onChange(multiple ? event.target.checked ? [...list, option.id] : list.filter(x => x !== option.id) : option.id)} />
        <span className="min-w-0 break-words">{option.text[locale]}</span>
      </label>
    ))}</div>
  }
  if (paired.has(kind)) {
    return <div className="grid gap-3">{options.map((option, i) => <label key={option.id} className="grid gap-1">
      {option.text[locale]}
      <select className={field} value={list[i] ?? ''} onChange={event => onChange(options.map((_, index) =>
        index === i ? event.target.value : list[index] ?? ''))}>
        <option value="">{t('Choose a target', 'اختر عنصرًا')}</option>
        {targets.map(target => <option key={target.id} value={target.id}>{target.text[locale]}</option>)}
      </select>
    </label>)}</div>
  }
  if (kind === 'ordering') {
    const order = list.length ? list : options.map(option => option.id)
    function move(index: number, delta: number) {
      const next = [...order]
      const [item] = next.splice(index, 1)
      next.splice(index + delta, 0, item)
      onChange(next)
    }
    return <div className="space-y-3">
      <ol className="grid gap-2">{order.map((item, index) => <li key={item} className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card p-2">
        <span className="min-w-0 break-words">{index + 1}. {options.find(option => option.id === item)?.text[locale]}</span>
        <div className="flex gap-1">
          <button type="button" className={action} aria-label={t('Move up', 'حرّك لأعلى') + ' ' + (index + 1)} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
          <button type="button" className={action} aria-label={t('Move down', 'حرّك لأسفل') + ' ' + (index + 1)} disabled={index === order.length - 1} onClick={() => move(index, 1)}>↓</button>
        </div>
      </li>)}</ol>
      <button type="button" className={action} onClick={() => onChange(order)}>{t('Use this order', 'اعتمد هذا الترتيب')}</button>
    </div>
  }
  if (kind === 'web' || kind === 'api') return <Practical key={id} kind={kind} manual={task.manual} value={value} onChange={onChange} locale={locale} />
  const text = typeof value === 'string' ? value : ''
  return <label className="grid gap-1">
    {t('Your answer', 'إجابتك')}
    {written.has(kind) ? <textarea className={field} rows={7} maxLength={8000} value={text} onChange={e => onChange(e.target.value)} />
      : <input className={field} maxLength={300} value={text} onChange={e => onChange(e.target.value)} />}
  </label>
}

function Practical({ kind, manual, value, onChange, locale }: {
  kind: 'web' | 'api'; manual: boolean; value?: Answer; onChange: (answer: Answer) => void; locale: Locale
}) {
  const t = language(locale)
  const observation = value && typeof value === 'object' && !Array.isArray(value) ? value : undefined
  const [input, setInput] = useState(observation?.input ?? '')
  const [responseBody, setResponseBody] = useState<Record<string, string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const output = observation && observation.status > 0 ? fixture(kind, observation.input) : null
  async function run() {
    setFailed(false)
    if (kind === 'web') {
      onChange({ input, status: fixture(kind, input).status, notes: observation?.notes ?? '' })
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/assessments?product=' + encodeURIComponent(input), { cache: 'no-store' })
      if (![200, 400, 404].includes(response.status)) throw Error('Unexpected status')
      setResponseBody(await response.json())
      onChange({ input, status: response.status, notes: '' })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return <div className="space-y-3 rounded-lg border bg-card p-4">
    <p>{kind === 'api' ? t('Synthetic product lookup. Use product ID 42 for the sample item.', 'بحث تجريبي عن منتج. معرّف المنتج النموذجي هو 42.')
      : t('Synthetic registration form. Use fictional data.', 'نموذج تسجيل تجريبي. استخدم بيانات وهمية.')}</p>
    {kind === 'api' && <code dir="ltr" className="block break-all">GET /products?id=</code>}
    <label className="grid gap-1">{kind === 'api' ? t('Product ID', 'معرّف المنتج') : t('Test email', 'بريد تجريبي')}
      <input type="text" className={field} maxLength={240} value={input} onChange={e => setInput(e.target.value)} />
    </label>
    <button type="button" className={action} disabled={busy} onClick={() => void run()}>{kind === 'api' ? t('Run request', 'نفّذ الطلب') : t('Test registration', 'اختبر التسجيل')}</button>
    {failed && <p role="alert" className="text-destructive">{t('The request failed. Try again.', 'تعذّر تنفيذ الطلب. حاول مرة أخرى.')}</p>}
    {output && <output className="block rounded-md border bg-background p-3 font-mono text-sm [overflow-wrap:anywhere]" dir="ltr">
      HTTP {observation?.status} · {JSON.stringify(responseBody ?? output.body)}
    </output>}
    {manual && <label className="grid gap-1">{t('Describe what you observed', 'صف ملاحظاتك')}
      <textarea className={field} rows={5} maxLength={8000} value={observation?.notes ?? ''} onChange={e => onChange({
        input: observation?.input ?? '', status: observation?.status ?? 0, notes: e.target.value,
      })} />
    </label>}
  </div>
}

