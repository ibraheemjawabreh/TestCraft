import 'server-only'
import { ApiError } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import type { Answer, Draft, ReviewState, Task } from './model'

export type Localized = { en: string; ar: string }
export type Context = { module: Localized; path: Localized; path_id: string }
export type Attempt = { id: string; version: number; submitted_at: string; total: number; earned: number; pending: number; student?: string }
export type Overview = {
  module_id: string; path_id: string; module: Localized; path: Localized; version: number | null;
  max_points: number; total_lessons: number; completed_lessons: number; remaining_lessons: number;
  title: Localized | null; tasks: number; available: boolean; attempts: number; pending: number; best: number | null; latest: Attempt | null
}
export type Sheet = { version: number; sheet: Draft; context: Context; history: Attempt[] }
export type Studio = {
  draft: Draft; revision: number; version: number | null; context: Context; changed: boolean; coverage: string;
  withdrawal?: { version: number; reason: string; withdrawn_at: string } | null;
  history: Attempt[]; attempts: number; metrics: { task_id: string; attempts: number; pending: number; incorrect: number }[];
  lessons: (Localized & { id: string; objectives_en: string[] | null; objectives_ar: string[] | null })[]
}
export type OutcomeRow = {
  attempt_id: string; task_id: string; answer: Answer | null; max_points: number; points: number | null;
  manual: boolean; state: ReviewState; feedback: string | null; revision: number
}
export type QueueRow = OutcomeRow & { submitted_at: string; version: number; context: Context; student: string; title: Localized; task: Task }
export type Result = {
  attempt: Attempt; sheet: Draft; outcomes: OutcomeRow[]; module: string | null; context: Context;
  reviews: { task_id: string; revision: number; points: number | null; feedback: string; reviewed_at: string }[]
}
export type Duplicate = {
  task_id: string; module_id: string | null; module_title: Localized | null; prompt: Localized; reason: string;
  assessment_id?: string; matching_task_id?: string; source?: 'draft' | 'published'; version?: number | null
}
export type Preview = { warnings: Duplicate[]; token: string }
export type Save = Preview & { revision: number; version: number | null }
export type Operation = 'overview' | 'load' | 'grading' | 'result' | 'manage' | 'preview' | 'save' | 'withdraw' | 'queue' | 'coverage' | 'review' | 'admin_result' | 'retry' | 'submit'
export type AttemptId = { id: string }
export type DatabaseReply<T> = { data: T; error?: never } | { error: string; warnings?: Duplicate[]; token?: string; data?: never }

export async function assessmentCall<T>(actor: string, operation: Operation, id: string | null = null, body: object = {}): Promise<DatabaseReply<T>> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || !process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    return { error: 'service-config-required' }
  }
  const { data, error } = await createServiceClient().rpc('assessment_studio', {
    p_actor: actor, p_action: operation, p_id: id, p_body: body,
  })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return { error: 'setup-required' }
    console.error('Assessment database request failed', operation, error.code)
    throw new ApiError(500, 'assessment-failed')
  }
  if (data && typeof data.error === 'string') return data
  return { data: data as T }
}
export function pageOffset(value: string | undefined) {
  return /^\d{1,4}$/u.test(value ?? '') ? Math.min(1000, Number(value)) * 20 : 0
}

