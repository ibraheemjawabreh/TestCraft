'use client'

import {useLeaveGuard} from '@/components/admin/leave-guard'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Locale } from '@/i18n/config'
import { assessmentError, language } from '@/lib/assessments/copy'
import { action, field, primary } from './task-input'

export function ReviewForm({ attempt, task, revision, score, max, initialFeedback, locale }: {
  attempt: string; task: string; revision: number; score: number | null; max: number;
  initialFeedback: string; locale: Locale
}) {
  const t = language(locale)
  const router = useRouter()
  const [points, setPoints] = useState(score == null ? '' : String(score))
  const [feedback, setFeedback] = useState(initialFeedback)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  useLeaveGuard(!saved && (feedback!==initialFeedback || points!==(score==null?'':String(score))),locale)
  const templates = [
    t('Clear, reproducible and supported by evidence.', 'الإجابة واضحة وقابلة لإعادة الإنتاج ومدعومة بأدلة.'),
    t('Add the expected and observed results and clarify the reproduction steps.', 'أضف النتائج المتوقعة والفعلية ووضّح خطوات إعادة الإنتاج.'),
    t('Explain your reasoning and add a concrete example.', 'وضّح طريقة تحليلك وأضف مثالًا محددًا.'),
  ]
  async function save(reopen: boolean) {
    if (busy) return
    setError('')
    if ((!reopen && (!points || !Number.isInteger(Number(points)) || Number(points) < 0 || Number(points) > max)) || !feedback.trim()) {
      setError(assessmentError('invalid-review', locale))
      return
    }
    setBusy(true)
    setSaved(false)
    try {
      const response = await fetch('/api/assessments', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'review', attempt, task, revision, points: reopen ? null : Number(points), feedback }) })
      if (!response.ok) return setError(assessmentError((await response.json()).error, locale, 'admin'))
      setSaved(true)
      router.refresh()
    } catch { setError(assessmentError('', locale)) } finally { setBusy(false) }
  }
  return <form className="space-y-3" onSubmit={e => { e.preventDefault(); void save(false) }}>
    <fieldset disabled={busy || saved} className="min-w-0 space-y-3">
      <label className="block max-w-32">{t('Points', 'النقاط')} / {max}
        <input type="number" className={field} min={0} max={max} value={points} onChange={e => setPoints(e.target.value)} />
      </label>
      <label className="block">{t('Feedback template', 'قالب الملاحظات')}<select className={field} value="" onChange={e => setFeedback(e.target.value)}>
        <option value="">{t('Choose a template', 'اختر قالبًا')}</option>
        {templates.map(text => <option key={text} value={text}>{text}</option>)}
      </select></label>
      <label className="block">{t('Feedback or reopening reason', 'الملاحظات أو سبب إعادة الفتح')}
        <textarea className={field} rows={4} value={feedback} maxLength={4000} onChange={e => setFeedback(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary}>{score == null ? t('Complete review', 'إكمال المراجعة') : t('Correct grade', 'تصحيح الدرجة')}</button>
        {score != null && <button type="button" className={action} onClick={() => void save(true)}>{t('Reopen review', 'إعادة فتح المراجعة')}</button>}
      </div>
    </fieldset>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {saved && <p role="status">{t('Review saved', 'تم حفظ المراجعة')}</p>}
  </form>
}

