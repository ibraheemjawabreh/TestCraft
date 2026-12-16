'use client'

import {useLeaveGuard} from '@/components/admin/leave-guard'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { choice, draftSchema, editableDraftSchema, importSchema, paired, practicalCases, publicTask, types, written, type Answer, type Draft, type Task, type TaskType } from '@/lib/assessments/model'
import { assessmentError, language, taskName } from '@/lib/assessments/copy'
import type { Localized, Preview, Save } from '@/lib/assessments/data'
import type { Locale } from '@/i18n/config'
import { action, field, primary, TaskInput } from './task-input'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'

const empty = { en: '', ar: '' }
const option = () => ({ id: crypto.randomUUID(), text: empty })
function blank(kind: TaskType): Task {
  const options = choice.has(kind) || paired.has(kind) || kind === 'ordering' ? [option(), option()] : []
  return {
    id: crypto.randomUUID(), kind, prompt: empty, explanation: empty, rubric: empty,
    objective: empty, skill: '', scenario: '', difficulty: 'beginner', tags: [],
    points: 10, manual: written.has(kind), partial: false, options, targets: paired.has(kind) ? [option(), option()] : [],
    correct: kind === 'ordering' ? options.map(o => o.id) : [], check: null,
  }
}
function Bilingual({ label, value, change, long = false }: { label: string; value: Localized; change: (value: Localized) => void; long?: boolean }) {
  return <div className="grid gap-2 sm:grid-cols-2">{(['en', 'ar'] as const).map(lang => {
    const props = { className: field, dir: lang === 'ar' ? 'rtl' as const : 'ltr' as const, lang, value: value[lang],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ ...value, [lang]: e.target.value }) }
    return <label className="grid min-w-0 gap-1 text-sm" key={lang}>
      {label} ({lang.toUpperCase()}){long ? <textarea {...props} rows={4} /> : <input {...props} />}
    </label>
  })}</div>
}

const cases: Record<typeof practicalCases[number], Localized> = {
  'blank-email': { en: 'Empty email → 422', ar: 'بريد فارغ ← 422' },
  'valid-email': { en: 'Valid email → 201', ar: 'بريد صالح ← 201' },
  'product-found': { en: 'Existing product → 200', ar: 'منتج موجود ← 200' },
  'product-missing': { en: 'Missing product → 404', ar: 'منتج غير موجود ← 404' },
  'invalid-product': { en: 'Invalid product ID → 400', ar: 'معرّف منتج غير صالح ← 400' },
}

function TaskEditor({ task, locale, change }: { task: Task; locale: Locale; change: (value: Task) => void }) {
  const t = language(locale)
  const set = (value: Partial<Task>) => change({ ...task, ...value })
  const updateCorrect = (index: number, id: string, length: number) =>
    set({ correct: Array.from({ length }, (_, i) => i === index ? id : task.correct[i] ?? '') })
  function options(key: 'options' | 'targets', label: string) {
    return <fieldset className="space-y-2 rounded-lg border p-3">
      <legend className="px-1">{label}</legend>
      {task[key].map((item, i) => <div key={item.id} className="grid gap-2 border-b pb-2">
        <Bilingual label={label + ' ' + (i + 1)} value={item.text} change={value =>
          set({ [key]: task[key].map(entry => entry.id === item.id ? { ...entry, text: value } : entry) })} />
        <button className={action + ' justify-self-start'} type="button" onClick={() => set({
          [key]: task[key].filter(entry => entry.id !== item.id),
          correct: paired.has(task.kind) && key === 'options' ? task.correct.filter((_, index) => index !== i) : task.correct.map(value => value === item.id ? '' : value).filter(value => value || paired.has(task.kind)),
        })}>{t('Remove item', 'حذف العنصر')}</button>
      </div>)}
      <button type="button" className={action} disabled={task[key].length >= 16} onClick={() => {
        const item = option()
        set({ [key]: [...task[key], item], ...(task.kind === 'ordering' ? { correct: [...task.correct, item.id] } : {}) })
      }}>{t('Add item', 'إضافة عنصر')}</button>
    </fieldset>
  }
  return <div className="space-y-4">
    <Bilingual label={t('Task prompt', 'نص المهمة')} value={task.prompt} change={prompt => set({ prompt })} long />
    <Bilingual label={t('Learning objective', 'هدف التعلّم')} value={task.objective} change={objective => set({ objective })} />
    <div className="grid gap-3 sm:grid-cols-2">
      <label>{t('Skill', 'المهارة')}<input className={field} value={task.skill} onChange={e => set({ skill: e.target.value })} /></label>
      <label>{t('Scenario identifier', 'معرّف السيناريو')}<input className={field} value={task.scenario} onChange={e => set({ scenario: e.target.value })} /></label>
      <label>{t('Points', 'النقاط')}<input type="number" className={field} min={1} max={100} value={task.points} onChange={e => set({ points: Number(e.target.value) })} /></label>
      <label>{t('Difficulty', 'الصعوبة')}<select className={field} value={task.difficulty} onChange={e => set({ difficulty: e.target.value as Task['difficulty'] })}>
        <option value="beginner">{t('Beginner', 'مبتدئ')}</option>
        <option value="intermediate">{t('Intermediate', 'متوسط')}</option>
        <option value="advanced">{t('Advanced', 'متقدم')}</option>
      </select></label>
      <label className="sm:col-span-2">{t('Tags, separated by commas', 'وسوم مفصولة بفواصل')}
        <input className={field} defaultValue={task.tags.join(', ')} onBlur={e => set({ tags: e.target.value.split(/[,،]/u).map(tag => tag.trim()).filter(Boolean) })} /></label>
    </div>
    {(choice.has(task.kind) || paired.has(task.kind) || task.kind === 'ordering') && options('options', t('Items', 'العناصر'))}
    {paired.has(task.kind) && options('targets', t('Targets', 'خيارات المطابقة أو التصنيف'))}
    {choice.has(task.kind) && <fieldset className="space-y-2"><legend>{t('Correct choices', 'الخيارات الصحيحة')}</legend>
      {task.options.map((item, i) => <label className="flex gap-2" key={item.id}>
        <input type={task.kind === 'multiple' ? 'checkbox' : 'radio'} name={'correct-' + task.id} checked={task.correct.includes(item.id)}
          onChange={event => set({ correct: task.kind === 'multiple'
            ? event.target.checked ? [...task.correct, item.id] : task.correct.filter(id => id !== item.id) : [item.id] })} />
        <span>{i + 1}. {item.text[locale]}</span>
      </label>)}
      {task.kind === 'multiple' && <label className="flex gap-2"><input type="checkbox" checked={task.partial}
        onChange={e => set({ partial: e.target.checked })} />{t('Allow partial credit with a penalty for incorrect selections', 'امنح نقاطًا جزئية مع خصم للخيارات الخاطئة')}</label>}
    </fieldset>}
    {task.kind === 'boolean' && <label>{t('Correct answer', 'الإجابة الصحيحة')}<select className={field} value={task.correct[0] ?? ''} onChange={e => set({ correct: [e.target.value] })}>
      <option value="">{t('Choose', 'اختر')}</option><option value="true">{t('True', 'صح')}</option><option value="false">{t('False', 'خطأ')}</option>
    </select></label>}
    {task.kind === 'blank' && <label>{t('Accepted answers, one per line', 'الإجابات المقبولة، كل إجابة في سطر')}
      <textarea className={field} defaultValue={task.correct.join('\n')} onBlur={e => set({ correct: e.target.value.split(/\r?\n/u).map(s => s.trim()).filter(Boolean) })} /></label>}
    {(task.kind === 'ordering' || paired.has(task.kind)) && <fieldset className="grid gap-2"><legend>{t('Correct arrangement', 'الترتيب أو الربط الصحيح')}</legend>
      {task.options.map((item, i) => <label className="grid gap-1" key={item.id}>
        {task.kind === 'ordering' ? t('Position', 'الموضع') + ' ' + (i + 1) : item.text[locale] || String(i + 1)}
        <select className={field} value={task.correct[i] ?? ''} onChange={e => updateCorrect(i, e.target.value, task.options.length)}>
          <option value="">{t('Choose', 'اختر')}</option>
          {(task.kind === 'ordering' ? task.options : task.targets).map((target, index) =>
            <option key={target.id} value={target.id}>{target.text[locale] || String(index + 1)}</option>)}
        </select>
      </label>)}
    </fieldset>}
    {task.kind === 'web' && <label className="flex gap-2"><input type="checkbox" checked={task.manual}
      onChange={e => set({ manual: e.target.checked, check: null })} />{t('Review manually', 'مراجعة يدوية')}</label>}
    {(task.kind === 'api' || (task.kind === 'web' && !task.manual)) && <label>{t('Expected observed result', 'النتيجة المتوقعة')}
      <select className={field} value={task.check ?? ''} onChange={e => set({ check: (e.target.value || null) as Task['check'] })}>
        <option value="">{t('Choose a verification rule', 'اختر قاعدة تحقق')}</option>
        {practicalCases.filter(value => task.kind === 'api' ? value.includes('product') : value.includes('email'))
          .map(value => <option key={value} value={value}>{cases[value][locale]}</option>)}
      </select></label>}
    {task.manual ? <Bilingual label={t('Private rubric and reference instructions', 'معايير التصحيح والتعليمات المرجعية الخاصة')} value={task.rubric} change={rubric => set({ rubric })} long />
      : <Bilingual label={t('Explanation after submission', 'الشرح بعد التسليم')} value={task.explanation} change={explanation => set({ explanation })} long />}
  </div>
}

export function AssessmentStudio({ module, locale, initial, initialRevision, initialVersion, coverage }: {
  module: string; locale: Locale; initial: Draft; initialRevision: number; initialVersion: number | null; coverage: string
}) {
  const t = language(locale)
  const router = useRouter()
  const [draft, setDraft] = useState(initial)
  const [savedDraft, setSavedDraft] = useState(initial)
  const [revision, setRevision] = useState(initialRevision)
  const [version, setVersion] = useState(initialVersion)
  const [type, setType] = useState<TaskType>('single')
  const [pending, setPending] = useState<'preview' | 'draft' | 'publish' | 'withdraw'>()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [lastPublished, setLastPublished] = useState<{ draft: Draft; coverage: string }>()
  const [studentLink, setStudentLink] = useState('')
  const [preview, setPreview] = useState<Preview>()
  const [showPreview, setShowPreview] = useState(false)
  const [approval, setApproval] = useState('')
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [withdrawReason, setWithdrawReason] = useState('')
  useLeaveGuard(savedDraft !== draft,locale)
  const alreadyPublished = lastPublished?.draft === draft && lastPublished.coverage === coverage
  function edit(next: Draft) {
    setDraft(next)
    setPreview(undefined)
    setApproval('')
    setShowPreview(false)
    setStatus('')
  }
  async function transact(mode: 'preview' | 'draft' | 'publish', next = draft) {
    setError('')
    setStatus('')
    const parsed = (mode === 'draft' ? editableDraftSchema : draftSchema).safeParse(next)
    if (!parsed.success) {
      setError(parsed.error.issues.map(issue => issue.path.join('.') + ' — ' + issue.message).join('\n'))
      return
    }
    setPending(mode)
    try {
      const response = await fetch('/api/assessments', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'preview' ? { action: 'preview', module, draft: parsed.data }
          : { action: 'save', module, draft: parsed.data, revision, coverage, publish: mode === 'publish', token: preview?.token ?? '', approval }) })
      const value = await response.json()
      if (value.warnings) setPreview(value)
      if (!response.ok) { setError(assessmentError(value.error, locale, 'admin')); return }
      if (mode === 'preview') {
        setAnswers({})
        setShowPreview(true)
      } else {
        const saved: Save = value
        setRevision(saved.revision)
        setVersion(saved.version)
        setSavedDraft(next)
        if (mode === 'publish' && saved.version !== null) {
          setLastPublished({ draft: next, coverage })
          setShowPreview(false)
          setStatus(t(
            'Version ' + saved.version + ' published. Eligible students can open it from My Assessments.',
            'تم نشر النسخة ' + saved.version + '. يمكن للطلاب المؤهّلين فتحها من «تقييماتي».',
          ))
        } else {
          setStatus(t('Draft saved', 'تم حفظ المسودّة'))
        }
        router.refresh()
      }
    } catch { setError(assessmentError('', locale)) } finally { setPending(undefined) }
  }
  async function withdrawVersion() {
    if (version === null || pending || !withdrawReason.trim()) return
    setError('')
    setPending('withdraw')
    try {
      const response = await fetch('/api/assessments', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'withdraw', module, revision, version, reason: withdrawReason }) })
      const value = await response.json()
      if (!response.ok) { setError(assessmentError(value.error, locale, 'admin')); setWithdrawOpen(false); return }
      setRevision(value.revision)
      setVersion(value.version)
      setLastPublished(undefined)
      setPreview(undefined)
      setShowPreview(false)
      setStudentLink('')
      setWithdrawReason('')
      setWithdrawOpen(false)
      setStatus(t('Published assessment withdrawn.', 'تم سحب التقييم المنشور.'))
      router.refresh()
    } catch {
      setError(assessmentError('', locale))
      setWithdrawOpen(false)
    } finally { setPending(undefined) }
  }
  async function copyStudentLink() {
    const url = new URL('/' + locale + '/academy/assessments/' + module, window.location.origin).href
    setStudentLink(url)
    try {
      await navigator.clipboard.writeText(url)
      setStatus(t('Student link copied. Open it while signed in as a student.', 'نُسخ رابط الطالب. افتحه وأنت مسجّل بحساب طالب.'))
    } catch {
      setStatus(t('Select the link below to copy it.', 'حدّد الرابط أدناه لنسخه.'))
    }
  }
  async function importFile(file?: File) {
    if (!file) return
    try {
      if (file.size > 2_000_000) throw Error(t('Import exceeds 2 MB.', 'حجم الاستيراد يتجاوز 2 ميغابايت.'))
      const parsed = importSchema.safeParse(JSON.parse(await file.text()))
      if (!parsed.success) throw Error(parsed.error.issues.map(issue => issue.path.join('.') + ' — ' + issue.message).join('\n'))
      const next = { ...draft, tasks: [...draft.tasks, ...parsed.data.tasks] }
      draftSchema.parse(next)
      edit(next)
      await transact('preview', next)
    } catch (problem) { setError(problem instanceof Error ? problem.message : assessmentError('', locale)) }
  }
  function move(index: number, distance: number) {
    const tasks = [...draft.tasks]
    const [task] = tasks.splice(index, 1)
    tasks.splice(index + distance, 0, task)
    edit({ ...draft, tasks })
  }

  return <fieldset disabled={pending !== undefined} className="min-w-0 space-y-5 rounded-xl border bg-card p-4 sm:p-6">
    <legend className="px-2 font-semibold">{version ? t('Published version', 'النسخة المنشورة') + ' ' + version : t('Draft', 'مسودّة')}</legend>
    {savedDraft !== draft && <p className="text-sm text-primary">
      {t('Unsaved draft changes. Save the draft to update its questions.', 'تغييرات غير محفوظة. احفظ المسودّة لتحديث أسئلتها.')}
    </p>}
    <Bilingual label={t('Assessment title', 'عنوان التقييم')} value={draft.title} change={title => edit({ ...draft, title })} />
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1">{t('Task template', 'قالب المهمة')}<select className={field} value={type} onChange={e => setType(e.target.value as TaskType)}>
        {types.map(kind => <option key={kind} value={kind}>{taskName(kind, locale)}</option>)}
      </select></label>
      <button type="button" className={action} disabled={draft.tasks.length >= 40}
        onClick={() => edit({ ...draft, tasks: [...draft.tasks, blank(type)] })}>{t('Add task', 'إضافة مهمة')}</button>
      <label className="grid min-w-0 gap-1">{t('Import assessment JSON', 'استيراد أسئلة JSON')}
        <input className="max-w-full text-sm" type="file" accept=".json,application/json" onChange={e => {
          void importFile(e.target.files?.[0]); e.target.value = ''
        }} /></label>
    </div>
    {!draft.tasks.length && <p className="text-sm text-muted-foreground">{t('The draft question bank is empty.', 'بنك أسئلة المسودّة فارغ.')}</p>}
    {draft.tasks.map((task, index) => <details key={task.id} className="rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">{index + 1}. {taskName(task.kind, locale)} · {task.points} {t('points', 'نقاط')}</summary>
      <div className="mt-3 space-y-4">
        <TaskEditor task={task} locale={locale} change={value => edit({ ...draft, tasks: draft.tasks.map(q => q.id === task.id ? value : q) })} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={action} disabled={!index} onClick={() => move(index, -1)}>{t('Move up', 'حرّك لأعلى')}</button>
          <button type="button" className={action} disabled={index === draft.tasks.length - 1} onClick={() => move(index, 1)}>{t('Move down', 'حرّك لأسفل')}</button>
          <button type="button" className={action} onClick={() => edit({ ...draft, tasks: draft.tasks.filter(q => q.id !== task.id) })}>{t('Remove from draft', 'حذف من المسودّة')}</button>
        </div>
      </div>
    </details>)}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={action} onClick={() => void transact('draft')}>{t('Save draft', 'حفظ المسودّة')}</button>
      <button type="button" className={action} onClick={() => void transact('preview')}>{t('Preview and check duplicates', 'معاينة وفحص التكرار')}</button>
      <button type="button" className={primary} disabled={alreadyPublished} onClick={() => void transact('publish')}>
        {pending === 'publish' ? t('Publishing…', 'جارٍ النشر…') : t('Publish version', 'نشر النسخة')}
      </button>
      {version !== null && <button type="button" className={action} onClick={() => void copyStudentLink()}>
        {t('Copy student link', 'نسخ رابط الطالب')}
      </button>}
      {version !== null && <button type="button" className={action} onClick={() => setWithdrawOpen(true)}>
        {t('Withdraw published assessment', 'سحب التقييم المنشور')}
      </button>}
    </div>
    {error && <p role="alert" className="whitespace-pre-wrap break-words text-sm text-destructive">{error}</p>}
    <p role="status" className={status ? 'rounded-md border bg-accent p-3 text-sm font-medium' : 'sr-only'}>{status}</p>
    {studentLink && <label className="grid gap-1 text-sm">{t('Link for student accounts', 'الرابط لحسابات الطلاب')}
      <input className={field} dir="ltr" readOnly value={studentLink} onFocus={event => event.currentTarget.select()} />
    </label>}
    {preview && <section className="space-y-2 rounded-md border p-3">
      <h2 className="font-semibold">{t('Question registry', 'سجل الأسئلة')}</h2>
      {preview.warnings.length === 0 ? <p>{t('No potential duplicates found.', 'لا يوجد تكرار محتمل.')}</p>
        : <><ul className="space-y-2">{preview.warnings.map((match, i) => <li key={i} className="break-words text-sm">
          {match.module_title?.[locale] ?? t('Same draft or archived module', 'المسودّة نفسها أو وحدة مؤرشفة')} · {match.prompt[locale]} · {
            ({ exact: t('Exact', 'مطابق'), normalized: t('Normalized', 'نص مكافئ'), similar: t('Similar wording', 'صياغة متشابهة'),
              'skill-scenario': t('Skill and scenario', 'المهارة والسيناريو'), practical: t('Practical verification', 'التحقق العملي'),
              'same-draft': t('Repeated in draft', 'مكرر في المسودّة') } as Record<string, string>)[match.reason]
          }
          {match.source && <span className="ms-1 text-muted-foreground">
            {' · '}{match.source === 'published'
              ? t('Published version', 'النسخة المنشورة') + ' ' + match.version
              : t('Saved draft', 'مسودّة محفوظة')}
          </span>}
          {match.module_id && <a className="ms-2 text-primary underline" href={'/' + locale + '/admin/curriculum/assessments/' + match.module_id}
            target="_blank" rel="noopener noreferrer">{t('Open assessment', 'فتح التقييم')}</a>}
        </li>)}</ul><label className="grid gap-1">{t('Reason to approve legitimate progression', 'سبب اعتماد التدرّج المشروع')}
          <textarea className={field} value={approval} maxLength={1000} onChange={e => setApproval(e.target.value)} /></label></>}
    </section>}
    {showPreview && <section className="space-y-4 border-t pt-4">
      <h2 className="font-semibold">{t('Student preview', 'معاينة الطالب')} · {draft.title[locale]}</h2>
      {draft.tasks.map(task => <fieldset className="min-w-0 space-y-2 rounded-md border p-3" key={task.id}>
        <legend>{taskName(task.kind, locale)}</legend><p className="whitespace-pre-wrap break-words">{task.prompt[locale]}</p>
        <TaskInput task={publicTask(task)} value={answers[task.id]} onChange={answer => setAnswers({ ...answers, [task.id]: answer })} locale={locale} />
      </fieldset>)}
    </section>}
    <AlertDialog open={withdrawOpen} onOpenChange={open => { if (!pending) setWithdrawOpen(open) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Withdraw published assessment', 'سحب التقييم المنشور')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              'Students will stop receiving this published version. Its saved draft stays in the question bank. Clear and save that draft too if its questions were added here by mistake. Historical versions, attempts and grades remain accessible.',
              'سيتوقف عرض هذه النسخة للطلاب. تبقى المسودّة المحفوظة في بنك الأسئلة، فاحذف أسئلتها واحفظها أيضًا إن أُضيفت هنا بالخطأ. تظل النسخ السابقة والمحاولات والدرجات متاحة في السجل.',
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label className="grid gap-1 text-sm">{t('Withdrawal reason', 'سبب السحب')}
          <textarea className={field} maxLength={1000} value={withdrawReason} disabled={!!pending}
            onChange={event => setWithdrawReason(event.target.value)} />
        </label>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={!!pending}>{t('Cancel', 'إلغاء')}</AlertDialogCancel>
          <AlertDialogAction disabled={!!pending || !withdrawReason.trim()} onClick={event => {
            event.preventDefault()
            void withdrawVersion()
          }}>{pending === 'withdraw' ? t('Withdrawing…', 'جارٍ السحب…') : t('Confirm withdrawal', 'تأكيد السحب')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </fieldset>
}

