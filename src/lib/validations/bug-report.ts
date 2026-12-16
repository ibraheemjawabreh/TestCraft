import { z } from 'zod'
import { safeReportEvidence } from '@/lib/academy/report-evidence'

/**
 * Zod schema for bug report submission.
 * All validation messages are i18n keys resolved on the client.
 */
export const bugReportSchema = z.object({
  environment: z.string().trim().min(3, 'environmentMin').max(500, 'environmentMax'),
  evidence_url: z.string().trim().max(2000, 'evidenceInvalid').refine(v => !v || !!safeReportEvidence(v), 'evidenceInvalid').optional().default(''),

  title: z
    .string().trim()
    .min(5, 'reportTitleMin')
    .max(140, 'reportTitleMax'),

  steps_to_reproduce: z
    .string().trim()
    .min(20, 'stepsMin')
    .max(3000, 'stepsMax'),

  expected_result: z
    .string().trim()
    .min(10, 'resultMin')
    .max(1500, 'resultMax'),

  actual_result: z
    .string().trim()
    .min(10, 'resultMin')
    .max(1500, 'resultMax'),

  reported_severity: z.enum(['Low', 'Medium', 'High', 'Critical'], {
    error: 'severityRequired',
  }),
})

export const reportSubmissionSchema = bugReportSchema.extend({
  challengeId: z.guid(),
  attemptId: z.guid().nullable().optional(),
  request_id: z.guid(),
  // Existing clients sent this field. The transaction derives it from the challenge.
  labTemplateId: z.guid().nullable().optional(),
}).strict()

export type BugReportFormValues = z.infer<typeof bugReportSchema>
