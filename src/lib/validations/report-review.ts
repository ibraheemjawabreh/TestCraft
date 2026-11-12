import { z } from 'zod'

export const reportReviewSchema = z.strictObject({
  attemptId: z.guid(),
  challengeId: z.guid(),
  status: z.enum(['approved', 'rejected']),
  adminFeedback: z.string().trim().max(3000),
  isPassed: z.boolean(),
  reportUpdates: z.array(z.strictObject({
    id: z.guid(),
    feedback: z.string().trim().max(3000).optional(),
    status: z.enum(['Pending', 'Reviewed', 'Rejected']),
    adminClassification: z.enum(['valid_bug', 'duplicate', 'not_a_bug', 'needs_improvement']).optional(),
    matchedHiddenBugId: z.guid().nullable().optional(),
  })).max(250),
  foundHiddenBugIds: z.array(z.guid()).max(250).optional(),
}).refine(value => value.status !== 'rejected' || (!value.isPassed && !!value.adminFeedback))
  .refine(value => new Set(value.reportUpdates.map(report => report.id)).size === value.reportUpdates.length)
