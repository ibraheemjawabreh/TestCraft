'use client'

import { lazy, Suspense, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FlaskConical } from 'lucide-react'
import { challengeReportsCopy } from '@/i18n/challenge-reports'
import type { Locale } from '@/i18n/config'
import type { ReportFormDictionary } from './bug-report-form'

const PracticalApp = lazy(() => import('@/components/practical-apps/PracticalAppRenderer').then(m => ({ default: m.PracticalAppRenderer })))
const ReportForm = lazy(() => import('./bug-report-form').then(m => ({ default: m.BugReportForm })))

export function ChallengeWorkspace({ challengeId, appKey, status, allowed, locale, dictionary, resetReportsHref }: {
  challengeId: string
  appKey: string | null
  status: string | null
  allowed: boolean
  locale: Locale
  dictionary: ReportFormDictionary
  resetReportsHref?: string
}) {
  const t = challengeReportsCopy(locale)
  const router = useRouter()
  const requestInFlight = useRef(false)
  const [opened, setOpened] = useState<{ id: string; config: Record<string, unknown> | null } | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const writable = !['reviewing', 'approved', 'rejected'].includes(status ?? '')
  const resume = status === 'started' || status === 'submitted'
  const startLabel = resume ? t.resume : status ? t.newAttempt : t.start

  async function launch() {
    if (requestInFlight.current) return
    requestInFlight.current = true
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/academy/challenges/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId }),
      })
      const result = await response.json()
      if (!response.ok || !result.data?.id) {
        setError(result.error === 'setup_required' ? t.setupRequired : result.error === 'attempt_closed' ? t.attemptClosed
          : result.error === 'challenge_unavailable' ? t.locked : dictionary.challengeLab.reportSubmitFailed)
        return
      }
      setOpened(result.data)
      router.refresh()
    } catch {
      setError(dictionary.challengeLab.reportSubmitFailed)
    } finally {
      requestInFlight.current = false
      setPending(false)
    }
  }

  return <section className="space-y-4 rounded-2xl border border-border bg-card/60 p-5 sm:p-6" aria-labelledby="challenge-workspace">
    <h2 id="challenge-workspace" className="flex items-center gap-2 font-heading text-xl font-semibold">
      <FlaskConical size={19} className="text-primary" aria-hidden="true" />{t.workspace}
    </h2>
    {allowed && writable && opened ? <>
      {appKey && <Suspense fallback={<p role="status">{dictionary.academy.submitting}</p>}>
        <PracticalApp challengeId={challengeId} appKey={appKey} config={opened.config} locale={locale} />
      </Suspense>}
      <details className="rounded-xl border border-primary/30 bg-background/50 p-4">
        <summary className="cursor-pointer font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          {dictionary.challengeLab.submitBugReport}
        </summary>
        <div className="mt-4">
          <Suspense fallback={<p role="status">{dictionary.academy.submitting}</p>}>
            <ReportForm challengeId={challengeId} attemptId={opened.id} dictionary={dictionary}
              locale={locale} resetReportsHref={resetReportsHref} />
          </Suspense>
        </div>
      </details>
    </> : <>
      <p className="text-sm text-muted-foreground">{!allowed ? t.locked : status === 'reviewing' ? t.underReview : t.startHint}</p>
      {allowed && status !== 'reviewing' && <button type="button" disabled={pending} onClick={launch}
        className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {pending ? dictionary.academy.submitting : startLabel}
      </button>}
    </>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>
}
