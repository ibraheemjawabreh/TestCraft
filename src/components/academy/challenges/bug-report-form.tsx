'use client'
import type { z } from 'zod'

import { useState, useTransition, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Send } from 'lucide-react'
import { bugReportSchema, type BugReportFormValues } from '@/lib/validations/bug-report'
import type { Dictionary } from '@/i18n/types'
import type { Database } from '@/types/database.types'
import type { Locale } from '@/i18n/config'
import { challengeReportsCopy } from '@/i18n/challenge-reports'

type SeverityLevel = Database['public']['Enums']['severity_level']

export type ReportFormDictionary = Pick<Dictionary, 'challengeLab' | 'validation'> & {
  academy: Pick<Dictionary['academy'], 'low' | 'medium' | 'high' | 'critical' | 'submitting'>
  factory: Pick<Dictionary['factory'], 'lab'>
}

interface BugReportFormProps {
  challengeId: string
  attemptId?: string
  resetReportsHref?: string
  locale?: Locale
  dictionary: ReportFormDictionary
}

const SEVERITIES: SeverityLevel[] = ['Low', 'Medium', 'High', 'Critical']

const SEVERITY_STYLE: Record<SeverityLevel, string> = {
  Low: 'border-blue-500/40 text-blue-400 peer-checked:bg-blue-500/10 peer-checked:border-blue-400',
  Medium: 'border-amber-500/40 text-amber-400 peer-checked:bg-amber-500/10 peer-checked:border-amber-400',
  High: 'border-orange-500/40 text-orange-400 peer-checked:bg-orange-500/10 peer-checked:border-orange-400',
  Critical: 'border-red-500/40 text-red-400 peer-checked:bg-red-500/10 peer-checked:border-red-400',
}

function resolveValidationMessage(key: string, dictionary: ReportFormDictionary): string {
  const map: Record<string, string> = {
    reportTitleMin: dictionary.validation.reportTitleMin,
    reportTitleMax: dictionary.validation.reportTitleMax,
    stepsMin: dictionary.validation.stepsMin,
    stepsMax: dictionary.validation.stepsMax,
    resultMin: dictionary.validation.resultMin,
    resultMax: dictionary.validation.resultMax,
    severityRequired: dictionary.validation.severityRequired,
    required: dictionary.validation.required,
  }
  return map[key] ?? key
}

export function BugReportForm({ challengeId, attemptId, resetReportsHref, locale = 'en', dictionary }: BugReportFormProps) {
  const router = useRouter()
  const requestId = useRef<string | null>(null)
  const submitting = useRef(false)
  const labels = challengeReportsCopy(locale)
  const [serverError, setServerError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof bugReportSchema>, unknown, BugReportFormValues>({
    resolver: zodResolver(bugReportSchema),
  })

  const selectedSeverity = watch('reported_severity')
  const isLoading = isSubmitting || isPending

  const onSubmit = (data: BugReportFormValues) => {
    if (submitting.current) return
    requestId.current ||= crypto.randomUUID()
    submitting.current = true
    setServerError(null)
    setSuccessMessage(null)

    startTransition(async () => {
      try {
        const res = await fetch('/api/academy/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...data, challengeId, attemptId, request_id: requestId.current }),
        })

        const json = (await res.json()) as { error?: string }

        if (!res.ok || json.error) {
          setServerError(json.error === 'attempt_closed' ? labels.attemptClosed
            : json.error === 'setup_required' ? labels.setupRequired
            : json.error === 'challenge_unavailable' ? labels.locked
            : json.error === 'invalid_report' ? labels.invalidReport : dictionary.challengeLab.reportSubmitFailed)
          return
        }

        setSuccessMessage(dictionary.challengeLab.reportSubmitted)
        reset()
        requestId.current = null
        if (resetReportsHref) router.replace(resetReportsHref, { scroll: false })
        else router.refresh()
      } catch {
        setServerError(dictionary.challengeLab.reportSubmitFailed)
      } finally {
        submitting.current = false
      }
    })
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-5"
    >
      <label className="block space-y-1 text-sm">{dictionary.factory.lab.environment}
        <input className="w-full rounded-lg border bg-background p-3" required disabled={isLoading}
          aria-invalid={!!errors.environment} aria-describedby={errors.environment ? 'report-environment-error' : undefined}
          maxLength={500} {...register('environment')} />
      </label>
      {errors.environment && <p id="report-environment-error" role="alert" className="text-sm text-destructive">
        {errors.environment.message === 'environmentMax' ? labels.environmentMax : labels.environmentMin}
      </p>}
      <label className="block space-y-1 text-sm">{dictionary.factory.lab.evidence}
        <input className="w-full rounded-lg border bg-background p-3" type="url" dir="ltr" disabled={isLoading}
          aria-invalid={!!errors.evidence_url} aria-describedby={errors.evidence_url ? 'report-evidence-error' : undefined}
          maxLength={2000} {...register('evidence_url')} />
      </label>
      {errors.evidence_url && <p id="report-evidence-error" role="alert" className="text-sm text-destructive">{labels.evidenceInvalid}</p>}
      {/* Title */}
      <div className="space-y-1.5">
        <label
          htmlFor="report-title"
          className="block text-sm font-medium text-foreground"
        >
          {dictionary.challengeLab.reportTitle}
          <span className="text-destructive ms-1" aria-hidden="true">*</span>
        </label>
        <input
          id="report-title"
          type="text"
          autoComplete="off"
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? 'report-title-error' : undefined}
          disabled={isLoading}
          className="block w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 transition-colors"
          placeholder={dictionary.factory.lab.titleExample}
          {...register('title')}
        />
        {errors.title && (
          <p id="report-title-error" className="text-xs text-destructive" role="alert">
            {resolveValidationMessage(errors.title.message ?? '', dictionary)}
          </p>
        )}
      </div>

      {/* Steps to Reproduce */}
      <div className="space-y-1.5">
        <label
          htmlFor="report-steps"
          className="block text-sm font-medium text-foreground"
        >
          {dictionary.challengeLab.stepsToReproduce}
          <span className="text-destructive ms-1" aria-hidden="true">*</span>
        </label>
        <textarea
          id="report-steps"
          aria-invalid={!!errors.steps_to_reproduce}
          aria-describedby={errors.steps_to_reproduce ? 'report-steps-error' : undefined}
          rows={5}
          disabled={isLoading}
          className="block w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 transition-colors resize-none"
          placeholder={dictionary.factory.lab.stepsExample}
          {...register('steps_to_reproduce')}
        />
        {errors.steps_to_reproduce && (
          <p id="report-steps-error" className="text-xs text-destructive" role="alert">
            {resolveValidationMessage(errors.steps_to_reproduce.message ?? '', dictionary)}
          </p>
        )}
      </div>

      {/* Expected Result */}
      <div className="space-y-1.5">
        <label
          htmlFor="report-expected"
          className="block text-sm font-medium text-foreground"
        >
          {dictionary.challengeLab.expectedResult}
          <span className="text-destructive ms-1" aria-hidden="true">*</span>
        </label>
        <textarea
          id="report-expected"
          aria-invalid={!!errors.expected_result}
          aria-describedby={errors.expected_result ? 'report-expected-error' : undefined}
          rows={3}
          disabled={isLoading}
          className="block w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 transition-colors resize-none"
          placeholder={dictionary.factory.lab.expectedExample}
          {...register('expected_result')}
        />
        {errors.expected_result && (
          <p id="report-expected-error" className="text-xs text-destructive" role="alert">
            {resolveValidationMessage(errors.expected_result.message ?? '', dictionary)}
          </p>
        )}
      </div>

      {/* Actual Result */}
      <div className="space-y-1.5">
        <label
          htmlFor="report-actual"
          className="block text-sm font-medium text-foreground"
        >
          {dictionary.challengeLab.actualResult}
          <span className="text-destructive ms-1" aria-hidden="true">*</span>
        </label>
        <textarea
          id="report-actual"
          aria-invalid={!!errors.actual_result}
          aria-describedby={errors.actual_result ? 'report-actual-error' : undefined}
          rows={3}
          disabled={isLoading}
          className="block w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 transition-colors resize-none"
          placeholder={dictionary.challengeLab.actualExample}
          {...register('actual_result')}
        />
        {errors.actual_result && (
          <p id="report-actual-error" className="text-xs text-destructive" role="alert">
            {resolveValidationMessage(errors.actual_result.message ?? '', dictionary)}
          </p>
        )}
      </div>

      {/* Severity */}
      <fieldset className="space-y-2" aria-describedby={errors.reported_severity ? 'report-severity-error' : undefined}>
        <legend className="block text-sm font-medium text-foreground">
          {dictionary.challengeLab.reportedSeverity}
          <span className="text-destructive ms-1" aria-hidden="true">*</span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SEVERITIES.map((sev) => (
            <label
              key={sev}
              className={`relative flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-sm font-medium transition-all focus-within:ring-2 focus-within:ring-primary ${SEVERITY_STYLE[sev]} ${
                selectedSeverity === sev ? 'ring-1 ring-current' : 'opacity-70 hover:opacity-100'
              } ${isLoading ? 'cursor-not-allowed opacity-50' : ''}`}
            >
              <input
                type="radio"
                name="reported_severity"
                className="peer sr-only"
                value={sev}
                disabled={isLoading}
                checked={selectedSeverity === sev}
                onChange={() => setValue('reported_severity', sev, { shouldValidate: true })}
              />
              {dictionary.academy[sev.toLowerCase() as 'low' | 'medium' | 'high' | 'critical']}
            </label>
          ))}
        </div>
        {errors.reported_severity && (
          <p id="report-severity-error" className="text-xs text-destructive" role="alert">
            {resolveValidationMessage(errors.reported_severity.message ?? '', dictionary)}
          </p>
        )}
      </fieldset>

      {/* Server messages */}
      {serverError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {serverError}
        </div>
      )}
      {successMessage && (
        <div
          role="status"
          className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-400"
        >
          {successMessage}
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={isLoading}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 transition-all"
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {dictionary.academy.submitting}
          </>
        ) : (
          <>
            <Send className="h-4 w-4" aria-hidden="true" />
            {dictionary.challengeLab.submitReport}
          </>
        )}
      </button>
    </form>
  )
}
