'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Info, MessageSquarePlus, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { FormattedDate } from '@/components/ui/formatted-date'
import { FeedbackCategoryBadge, FeedbackStatusBadge } from './feedback-badges'
import { feedbackCopy } from '@/lib/feedback/copy'
import {
  FEEDBACK_CATEGORIES,
  type FeedbackCategory,
  type UserFeedbackItem,
} from '@/lib/feedback/model'
import { cleanReportText, sanitizePagePath, sanitizeReference, summarizeUserAgent } from '@/lib/feedback/sanitize'
import type { Locale } from '@/i18n/config'

function newRequestId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

interface FeedbackPortalProps {
  locale: Locale
  initialItems: UserFeedbackItem[]
  initialError: string | null
  initialFromPath?: string
  initialCategory?: FeedbackCategory
  page?: number
  appVersion: string
}

export function FeedbackPortal({
  locale,
  page = 0,
  initialItems,
  initialError,
  initialFromPath,
  initialCategory,
  appVersion,
}: FeedbackPortalProps) {
  const copy = feedbackCopy(locale)
  const router = useRouter()
  const ar = locale === 'ar'

  const [items, setItems] = useState<UserFeedbackItem[]>(initialItems)
  const [category, setCategory] = useState<FeedbackCategory>(initialCategory ?? 'technical_issue')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [steps, setSteps] = useState('')
  const [pageReference, setPageReference] = useState(initialFromPath ?? '')
  const [requestId, setRequestId] = useState(newRequestId)
  const [browserLabel, setBrowserLabel] = useState<string>('')
  const [capturedPath, setCapturedPath] = useState<string>(initialFromPath || '/' + locale + '/feedback')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    setItems(initialItems)
  }, [initialItems])

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setBrowserLabel(summarizeUserAgent(navigator.userAgent) ?? '')
    }
    if (!initialFromPath && typeof window !== 'undefined') {
      const clean = sanitizePagePath(window.location.pathname)
      if (clean) setCapturedPath(clean)
    }
  }, [initialFromPath])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setErrorMsg('')
    setSuccessMsg('')

    const trimmedSubject = cleanReportText(subject).trim()
    const trimmedDesc = cleanReportText(description).trim()
    if (trimmedSubject.length < 4 || trimmedSubject.length > 160 || trimmedDesc.length < 10 || trimmedDesc.length > 4000) {
      setErrorMsg(copy.errors.validation)
      return
    }

    setBusy(true)
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_id: requestId,
          category,
          subject: trimmedSubject,
          description: trimmedDesc,
          steps_to_reproduce: cleanReportText(steps).trim() || null,
          page_reference: sanitizeReference(pageReference),
          context: {
            page_path: capturedPath,
            locale,
          },
        }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.ok) {
        const code = body?.error
        if (code === 'duplicate') setErrorMsg(copy.errors.duplicate)
        else if (code === 'rate_limited') setErrorMsg(copy.errors.rate_limited)
        else if (code === 'setup_required') setErrorMsg(copy.errors.setup_required)
        else if (code === 'invalid_input') setErrorMsg(copy.errors.validation)
        else setErrorMsg(copy.errors.generic)
        return
      }

      const newItem: UserFeedbackItem = {
        id: body.id,
        category,
        subject: trimmedSubject,
        description: trimmedDesc,
        steps_to_reproduce: cleanReportText(steps).trim() || null,
        page_reference: sanitizeReference(pageReference),
        status: body.status ?? 'submitted',
        public_response: null,
        public_responded_at: null,
        context: {
          page_path: capturedPath,
          locale,
          app_version: appVersion,
          ...(browserLabel ? { browser: browserLabel } : {}),
        },
        created_at: body.created_at ?? new Date().toISOString(),
        updated_at: body.created_at ?? new Date().toISOString(),
      }

      if (!body.deduplicated) {
        setItems((prev) => [newItem, ...prev.filter((x) => x.id !== newItem.id)])
      }
      setSubject('')
      setDescription('')
      setSteps('')
      setSuccessMsg(copy.submittedSuccess)
      setRequestId(newRequestId())
      if (page > 0) router.replace('/' + locale + '/feedback#my-feedback-heading')
      else router.refresh()
    } catch {
      setErrorMsg(copy.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8" dir={ar ? 'rtl' : 'ltr'}>
      <header className="academy-page-heading space-y-2 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2 text-primary font-semibold text-sm">
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          <span>TestCraft</span>
        </div>
        <h1 className="font-heading text-3xl font-extrabold tracking-tight text-foreground">{copy.title}</h1>
        <p className="max-w-3xl text-muted-foreground leading-relaxed">{copy.subtitle}</p>
      </header>

      {initialError === 'setup_required' && (
        <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          {copy.errors.setup_required}
        </div>
      )}

      <Card className="academy-surface">
        <CardHeader>
          <CardTitle>{copy.title}</CardTitle>
          <CardDescription>{copy.categories[category].hint}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onChange={() => setRequestId(newRequestId())} onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="space-y-2">
              <Label htmlFor="feedback-category">{copy.category}</Label>
              <div
                id="feedback-category"
                role="radiogroup"
                aria-label={copy.category}
                className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
              >
                {FEEDBACK_CATEGORIES.map((cat) => {
                  const selected = category === cat
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      onKeyDown={(event) => {
                        const delta = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: ar ? 1 : -1, ArrowRight: ar ? -1 : 1 }
                        if (!(event.key in delta)) return
                        event.preventDefault()
                        const count = FEEDBACK_CATEGORIES.length
                        const index = (FEEDBACK_CATEGORIES.indexOf(cat) + delta[event.key as keyof typeof delta] + count) % count
                        setCategory(FEEDBACK_CATEGORIES[index])
                        setRequestId(newRequestId())
                        event.currentTarget.parentElement?.querySelectorAll('button')[index]?.focus()
                      }}
                      disabled={busy}
                      onClick={() => { setCategory(cat); setRequestId(newRequestId()) }}
                      className={
                        'rounded-xl border p-3 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ' +
                        (selected
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-background hover:bg-accent/50 text-muted-foreground')
                      }
                    >
                      <span className="block text-sm font-semibold text-foreground">{copy.categories[cat].label}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                        {copy.categories[cat].hint}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="feedback-subject">{copy.subject}</Label>
                <span className="text-xs text-muted-foreground tabular-nums">{subject.trim().length}/160</span>
              </div>
              <Input
                id="feedback-subject"
                dir="auto"
                required
                minLength={4}
                maxLength={160}
                disabled={busy}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={copy.subjectPlaceholder}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="feedback-description">{copy.description}</Label>
                <span className="text-xs text-muted-foreground tabular-nums">{description.trim().length}/4000</span>
              </div>
              <Textarea
                id="feedback-description"
                dir="auto"
                required
                rows={5}
                minLength={10}
                maxLength={4000}
                disabled={busy}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={copy.descriptionPlaceholder}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="feedback-steps">{copy.steps}</Label>
                <Textarea
                  id="feedback-steps"
                  dir="auto"
                  rows={3}
                  maxLength={3000}
                  disabled={busy}
                  value={steps}
                  onChange={(e) => setSteps(e.target.value)}
                  placeholder={copy.stepsPlaceholder}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="feedback-page">{copy.pageReference}</Label>
                <Input
                  id="feedback-page"
                  dir="auto"
                  maxLength={240}
                  disabled={busy}
                  value={pageReference}
                  onChange={(e) => setPageReference(e.target.value)}
                  placeholder={copy.pageReferencePlaceholder}
                />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground space-y-2">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                <span>{copy.contextTitle}</span>
              </div>
              <p className="leading-relaxed">{copy.contextPrivacyNote}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-foreground/80">
                <span>
                  <strong>{copy.currentPage}:</strong> <bdi className="break-all" dir="ltr">{capturedPath}</bdi>
                </span>
                {appVersion && <span>
                  <strong>{copy.appVersion}:</strong> <bdi dir="ltr">v{appVersion}</bdi>
                </span>}
                {browserLabel && (
                  <span>
                    <strong>{copy.browser}:</strong> <bdi dir="ltr">{browserLabel}</bdi>
                  </span>
                )}
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={busy || initialError === 'setup_required'} className="min-h-11 px-6">
                {busy ? copy.submitting : copy.submit}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="my-feedback-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="my-feedback-heading" className="font-heading text-2xl font-bold">
            {copy.myFeedback}
          </h2>
          <span className="text-sm text-muted-foreground tabular-nums">{ar ? 'صفحة' : 'Page'} {page + 1}</span>
        </div>

        {initialError === 'unavailable' && (
          <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {copy.errors.generic}
          </p>
        )}

        {!initialError && items.length === 0 ? (
          <Card className="academy-surface">
            <CardContent className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
              <Info className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <p>{copy.myFeedbackEmpty}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <Card key={item.id} className="academy-surface">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <FeedbackCategoryBadge category={item.category} locale={locale} />
                      <FeedbackStatusBadge status={item.status} locale={locale} />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {copy.submittedAt}: <FormattedDate value={item.created_at} locale={locale} dateStyle="medium" timeStyle="short" />
                    </span>
                  </div>
                  <CardTitle dir="auto" className="pt-2 text-lg leading-snug break-words">
                    {item.subject}
                  </CardTitle>
                  {item.page_reference && (
                    <CardDescription dir="auto" className="break-all">
                      {copy.pageReference}: <bdi>{item.page_reference}</bdi>
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed text-foreground/90">
                    {item.description}
                  </p>
                  {item.steps_to_reproduce && (
                    <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-1">
                      <p className="text-xs font-semibold text-muted-foreground">{copy.steps}</p>
                      <p dir="auto" className="whitespace-pre-wrap break-words text-xs leading-relaxed">
                        {item.steps_to_reproduce}
                      </p>
                    </div>
                  )}
                  {item.public_response && (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          {copy.publicResponse}
                        </span>
                        {item.public_responded_at && (
                          <span className="text-xs text-muted-foreground">
                            <FormattedDate value={item.public_responded_at} locale={locale} dateStyle="medium" timeStyle="short" />
                          </span>
                        )}
                      </div>
                      <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed text-foreground">
                        {item.public_response}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
