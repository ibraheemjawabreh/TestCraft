import { cleanReportText, sanitizeReference } from './sanitize'
import { z } from 'zod'

export const FEEDBACK_CATEGORIES = [
  'technical_issue',
  'content_error',
  'assessment_issue',
  'feature_suggestion',
  'general_feedback',
] as const

export const FEEDBACK_STATUSES = [
  'submitted',
  'in_review',
  'in_progress',
  'resolved',
  'closed',
] as const

export const FEEDBACK_PRIORITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]
export type FeedbackPriority = (typeof FEEDBACK_PRIORITIES)[number]

const hasDisallowedControlChars = (value: string) => /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)

const safeText = (min: number, max: number) =>
  z
    .string()
    .transform((s) => s.trim())
    .refine((s) => !hasDisallowedControlChars(s), { message: 'Invalid characters' })
    .refine((s) => s.length >= min && s.length <= max, {
      message: `Must be between ${min} and ${max} characters`,
    })

const optionalSafeText = (max: number) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((s) => {
      if (s === undefined) return undefined
      if (s === null) return null
      const trimmed = s.trim()
      return trimmed.length ? trimmed : null
    })
    .refine((s) => s === undefined || s === null || (!hasDisallowedControlChars(s) && s.length <= max), {
      message: `Must be at most ${max} characters`,
    })

export const feedbackSubmissionSchema = z.strictObject({
  request_id: z.uuid(),
  category: z.enum(FEEDBACK_CATEGORIES),
  subject: z.string().transform(cleanReportText).pipe(safeText(4, 160)),
  description: z.string().transform(cleanReportText).pipe(safeText(10, 4000)),
  steps_to_reproduce: optionalSafeText(3000).transform(s => s ? cleanReportText(s) : s),
  page_reference: optionalSafeText(240).transform(sanitizeReference),
  context: z
    .strictObject({
      page_path: z.string().max(500).optional().nullable(),
      locale: z.enum(['en', 'ar']).optional().nullable(),
    })
    .optional(),
})

export const adminFeedbackUpdateSchema = z
  .strictObject({
    id: z.uuid(),
    status: z.enum(FEEDBACK_STATUSES).optional(),
    priority: z.enum(FEEDBACK_PRIORITIES).optional(),
    public_response: optionalSafeText(3000),
    internal_note: optionalSafeText(3000),
  })
  .refine(
    (v) =>
      v.status !== undefined ||
      v.priority !== undefined ||
      v.public_response !== undefined ||
      (v.internal_note !== null && v.internal_note !== undefined),
    { message: 'No changes provided' },
  )

export const adminFeedbackFilterSchema = z.strictObject({
  q: z.string().trim().max(160).optional(),
  category: z.enum(['all', ...FEEDBACK_CATEGORIES]).optional(),
  status: z.enum(['all', 'unresolved', ...FEEDBACK_STATUSES]).optional(),
  priority: z.enum(['all', ...FEEDBACK_PRIORITIES]).optional(),
  date_from: z.iso.date().optional(),
  date_to: z.iso.date().optional(),
  page: z.coerce.number().int().min(0).max(1000000).optional(),
})

export interface FeedbackContext {
  page_path?: string
  locale?: 'en' | 'ar'
  app_version?: string
  browser?: string
}

export interface UserFeedbackItem {
  id: string
  category: FeedbackCategory
  subject: string
  description: string
  steps_to_reproduce: string | null
  page_reference: string | null
  status: FeedbackStatus
  public_response: string | null
  public_responded_at: string | null
  context: FeedbackContext
  created_at: string
  updated_at: string
}

export interface AdminFeedbackSummary {
  total: number
  unresolved: number
  submitted: number
  in_review: number
  in_progress: number
  resolved: number
  closed: number
}

export interface AdminFeedbackRow {
  id: string
  user_id: string
  username: string
  category: FeedbackCategory
  subject: string
  page_reference: string | null
  status: FeedbackStatus
  priority: FeedbackPriority
  has_public_response: boolean
  notes_count: number
  created_at: string
  updated_at: string
}

export interface AdminFeedbackDetail {
  item: UserFeedbackItem & {
    user_id: string
    username: string
    priority: FeedbackPriority
  }
  notes: {
    id: string
    author_id: string | null
    author_name: string
    note: string
    created_at: string
  }[]
  events: {
    id: string
    actor_id: string | null
    actor_name: string
    event_type: 'submitted' | 'status_changed' | 'priority_changed' | 'public_response_updated' | 'internal_note_added'
    from_value: string | null
    to_value: string | null
    created_at: string
  }[]
}
