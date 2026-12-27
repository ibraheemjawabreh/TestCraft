'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Lock, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { FormattedDate } from '@/components/ui/formatted-date'
import { FeedbackPriorityBadge, FeedbackStatusBadge } from '@/components/feedback/feedback-badges'
import { feedbackCopy } from '@/lib/feedback/copy'
import {
  FEEDBACK_PRIORITIES,
  FEEDBACK_STATUSES,
  type AdminFeedbackDetail,
  type FeedbackPriority,
  type FeedbackStatus,
} from '@/lib/feedback/model'
import type { Locale } from '@/i18n/config'

export function FeedbackTriageForm({
  initialDetail,
  locale,
}: {
  initialDetail: AdminFeedbackDetail
  locale: Locale
}) {
  const copy = feedbackCopy(locale)
  const router = useRouter()
  const ar = locale === 'ar'

  const [detail, setDetail] = useState<AdminFeedbackDetail>(initialDetail)
  const [status, setStatus] = useState<FeedbackStatus>(initialDetail.item.status)
  const [priority, setPriority] = useState<FeedbackPriority>(initialDetail.item.priority)
  const [publicResponse, setPublicResponse] = useState<string>(initialDetail.item.public_response ?? '')
  const [internalNote, setInternalNote] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const hasChanges =
    status !== detail.item.status ||
    priority !== detail.item.priority ||
    publicResponse.trim() !== (detail.item.public_response ?? '').trim() ||
    internalNote.trim().length > 0

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !hasChanges) return
    setBusy(true)
    setErrorMsg('')
    setSuccessMsg('')

    try {
      const response = await fetch('/api/admin/feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: detail.item.id,
          status: status !== detail.item.status ? status : undefined,
          priority: priority !== detail.item.priority ? priority : undefined,
          public_response: publicResponse.trim() !== (detail.item.public_response ?? '').trim()
            ? publicResponse.trim() || null : undefined,
          internal_note: internalNote.trim() || null,
        }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.ok) {
        setErrorMsg(copy.errors.generic)
        return
      }
      setDetail(body as AdminFeedbackDetail)
      setStatus(body.item.status)
      setPriority(body.item.priority)
      setPublicResponse(body.item.public_response ?? '')
      setInternalNote('')
      setSuccessMsg(copy.admin.saved)
      router.refresh()
    } catch {
      setErrorMsg(copy.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6" dir={ar ? 'rtl' : 'ltr'}>
      <form onSubmit={handleSave} className="space-y-5">
        <div className="panel space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>{ar ? 'إدارة الحالة والأولوية' : 'Status & Priority'}</h2>
            <div className="flex flex-wrap gap-2">
              <FeedbackStatusBadge status={detail.item.status} locale={locale} />
              <FeedbackPriorityBadge priority={detail.item.priority} locale={locale} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-semibold">
              {copy.admin.status}
              <select
                value={status}
                disabled={busy}
                onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal"
              >
                {FEEDBACK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {copy.statuses[s]}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-sm font-semibold">
              {copy.admin.priority}
              <select
                value={priority}
                disabled={busy}
                onChange={(e) => setPriority(e.target.value as FeedbackPriority)}
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal"
              >
                {FEEDBACK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {copy.priorities[p]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/35 bg-card p-4 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-bold">{copy.admin.publicResponseTitle}</h2>
          </div>
          <p className="hint text-xs">{copy.admin.publicResponseHint}</p>
          <Textarea
            dir="auto"
            rows={4}
            maxLength={3000}
            disabled={busy}
            value={publicResponse}
            onChange={(e) => setPublicResponse(e.target.value)}
            aria-label={copy.admin.publicResponseTitle}
            placeholder={copy.admin.noPublicResponse}
          />
          {detail.item.public_responded_at && (
            <p className="text-xs text-muted-foreground">
              {copy.respondedAt}:{' '}
              <FormattedDate value={detail.item.public_responded_at} locale={locale} dateStyle="medium" timeStyle="short" />
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-bold">{copy.admin.internalNotes}</h2>
          </div>
          <p className="hint text-xs">{copy.admin.internalNotesHint}</p>

          {detail.notes.length === 0 ? (
            <p className="text-xs text-muted-foreground">{copy.admin.noNotes}</p>
          ) : (
            <ul className="space-y-2.5">
              {detail.notes.map((n) => (
                <li key={n.id} className="rounded-xl border border-border bg-card p-3 text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <strong className="text-foreground"><bdi>{n.author_name}</bdi></strong>
                    <FormattedDate value={n.created_at} locale={locale} dateStyle="medium" timeStyle="short" />
                  </div>
                  <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
                    {n.note}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <label className="grid gap-1.5 text-sm font-semibold">
            {copy.admin.addInternalNote}
            <Textarea
              dir="auto"
              rows={3}
              maxLength={3000}
              disabled={busy}
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
            />
          </label>
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {errorMsg}
          </p>
        )}

        {successMsg && (
          <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </p>
        )}

        <Button type="submit" disabled={busy || !hasChanges} className="min-h-11 px-6">
          {busy ? copy.admin.saving : copy.admin.saveChanges}
        </Button>
      </form>

      <section className="panel space-y-3">
        <h2>{copy.admin.history}</h2>
        <ul className="divide-y text-sm">
          {detail.events.map((ev) => {
            const label = copy.events[ev.event_type] ?? ev.event_type
            const formatValue = (v: string | null) => {
              if (!v) return null
              if (ev.event_type === 'status_changed' || ev.event_type === 'submitted') {
                return (copy.statuses as Record<string, string>)[v] ?? v
              }
              if (ev.event_type === 'priority_changed') {
                return (copy.priorities as Record<string, string>)[v] ?? v
              }
              return null
            }
            const fromText = formatValue(ev.from_value)
            const toText = formatValue(ev.to_value)
            return (
              <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-semibold">{label}</span>
                  {fromText && toText && (
                    <span className="text-muted-foreground">
                      {' '}
                      · <bdi>{fromText}</bdi> → <bdi>{toText}</bdi>
                    </span>
                  )}
                  {!fromText && toText && ev.event_type !== 'internal_note_added' && (
                    <span className="text-muted-foreground"> · {toText}</span>
                  )}
                  <span className="block text-xs text-muted-foreground">
                    <bdi>{ev.actor_name}</bdi>
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  <FormattedDate value={ev.created_at} locale={locale} dateStyle="medium" timeStyle="short" />
                </span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
