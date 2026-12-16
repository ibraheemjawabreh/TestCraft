'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { assessmentError, language, taskName } from '@/lib/assessments/copy'
import { answersSchema, type Answer, type PublicTask } from '@/lib/assessments/model'
import type { Locale } from '@/i18n/config'
import { action, primary, TaskInput } from './task-input'

export function AttemptForm({ locale, module, version, tasks, storageKey }: {
  locale: Locale; module: string; version: number; tasks: PublicTask[]; storageKey: string
}) {
  const router = useRouter()
  const t = language(locale)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [request, setRequest] = useState('')
  const [index, setIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
      const parsed = answersSchema.safeParse(saved?.answers)
      if (parsed.success) setAnswers(parsed.data)
      if (typeof saved?.request === 'string') setRequest(saved.request)
    } catch {}
  }, [storageKey])
  function persist(next: Record<string, Answer>, id: string) {
    try { sessionStorage.setItem(storageKey, JSON.stringify({ answers: next, request: id })) } catch {}
  }
  async function submit() {
    if (saving) return
    const id = request || crypto.randomUUID()
    setRequest(id)
    persist(answers, id)
    setError('')
    setSaving(true)
    try {
      const response = await fetch('/api/assessments', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', module, version, request: id, answers }) })
      const result = await response.json()
      if (!response.ok) return setError(assessmentError(result.error, locale))
      try { sessionStorage.removeItem(storageKey) } catch {}
      router.push('/' + locale + '/academy/assessments/results/' + result.id)
    } catch {
      setError(assessmentError('', locale))
    } finally {
      setSaving(false)
    }
  }
  const task = tasks[index]
  if (!task) return null
  const answered = tasks.filter(task => {
    const value = answers[task.id]
    return typeof value === 'string' ? value.trim() : Array.isArray(value) ? value.some(Boolean) : value && (value.status || value.notes.trim())
  }).length
  return <form className="space-y-5" onSubmit={event => { event.preventDefault(); void submit() }}>
    <p>{t('Answered', 'تمت الإجابة')}: {answered}/{tasks.length}</p>
    <progress className="w-full accent-primary" value={answered} max={tasks.length} aria-label={t('Assessment progress', 'تقدّم التقييم')} />
    <nav className="flex flex-wrap gap-2" aria-label={t('Tasks', 'المهام')}>
      {tasks.map((q, i) => <button type="button" className={action} key={q.id} onClick={() => setIndex(i)}
        aria-current={index === i ? 'step' : undefined}>{i + 1}</button>)}
    </nav>
    <fieldset key={task.id} className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-6">
      <legend className="px-2 text-sm font-semibold text-primary">{taskName(task.kind, locale)} · {task.points} {t('points', 'نقاط')}</legend>
      <p className="whitespace-pre-wrap break-words font-medium">{task.prompt[locale]}</p>
      {task.manual && <p className="text-sm text-muted-foreground">{t('A reviewer will grade this task.', 'سيقيّم مراجع هذه المهمة.')}</p>}
      <TaskInput task={task} locale={locale} value={answers[task.id]} onChange={answer => {
        const next = { ...answers, [task.id]: answer }
        setAnswers(next)
        persist(next, request)
      }} />
    </fieldset>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={action} disabled={!index} onClick={() => setIndex(index - 1)}>{t('Previous', 'السابق')}</button>
      <button type="button" className={action} disabled={index === tasks.length - 1} onClick={() => setIndex(index + 1)}>{t('Next', 'التالي')}</button>
      <button type="submit" className={primary} disabled={saving}>{saving ? t('Submitting…', 'جارٍ الإرسال…') : t('Submit assessment', 'إرسال التقييم')}</button>
    </div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </form>
}

