import 'server-only'
import { requireAdmin } from '@/lib/auth/require-admin'

import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/types/database.types'
import type { AttemptStatus } from '@/types/database'
import { completeChallengeAndUnlockNext } from '@/lib/academy/services/ProgressService'
import { apiUser } from '@/lib/auth/api-auth'
import { reportReviewSchema } from '@/lib/validations/report-review'

type BugReport = Database['public']['Tables']['bug_reports']['Row']
type ChallengeAttempt = Database['public']['Tables']['challenge_attempts']['Row']
type Profile = Database['public']['Tables']['profiles']['Row']
type Challenge = Database['public']['Tables']['challenges']['Row']
type HiddenBug = Database['public']['Tables']['hidden_bugs']['Row']

export interface HiddenBugItem {
  id: string
  bug_key: string | null
  bug_title: string
  actual_severity: Database['public']['Enums']['severity_level']
  bonus_xp: number | null
  is_active: boolean
}

export interface AttemptReviewData {
  attempt: ChallengeAttempt & { xp_awarded?: boolean; awarded_xp?: number }
  tester: Pick<Profile, 'username' | 'avatar_url' | 'current_level' | 'total_xp'>
  challenge: Pick<Challenge, 'id' | 'title' | 'scenario' | 'instructions' | 'base_xp_reward'>
  reports: BugReport[]
  hiddenBugs: HiddenBugItem[]
  awardedBugIds?: string[]
}

interface DataResult<T> {
  data: T | null
  error: string | null
}

export async function getAdminAttemptReview(
  challengeId: string,
  attemptId: string
): Promise<DataResult<AttemptReviewData>> {
  await requireAdmin('en')
  try {
    const supabase = await createClient()

    const { data: attempt, error: attemptError } = await supabase
      .from('challenge_attempts')
      .select(`
        *,
        profiles!challenge_attempts_user_id_fkey (
          username,
          avatar_url,
          current_level,
          total_xp
        ),
        challenges!challenge_attempts_challenge_id_fkey (
          id,
          title,
          scenario,
          instructions,
          base_xp_reward
        )
      `)
      .eq('id', attemptId)
      .eq('challenge_id', challengeId)
      .single()

    if (attemptError || !attempt) {
      console.error('getAdminAttemptReview error:', attemptError)
      return { data: null, error: 'Attempt not found.' }
    }

    const detailsResult = await supabase.rpc('curriculum_admin_review_details', { p_attempt: attemptId })
    const legacy = detailsResult.error?.code === 'PGRST202'
      ? await supabase.from('bug_reports').select('*').eq('attempt_id', attemptId).order('created_at')
      : null
    const details = detailsResult.data
    const reports = (legacy?.data ?? details?.reports ?? []) as BugReport[]

    if (legacy ? legacy.error : detailsResult.error) {
      return { data: null, error: 'Failed to fetch bug reports.' }
    }

    const { data: hiddenBugs, error: bugsError } = await supabase
      .from('hidden_bugs')
      .select('id, bug_key, bug_title, actual_severity, bonus_xp, is_active')
      .eq('challenge_id', challengeId)
      .eq('is_active', true)

    if (bugsError) {
      return { data: null, error: 'Failed to fetch hidden bugs.' }
    }

    const awardedBugIds = (details?.awarded_bug_ids || []) as string[]

    return {
      data: {
        attempt: {
          id: attempt.id,
          user_id: attempt.user_id,
          challenge_id: attempt.challenge_id,
          status: attempt.status,
          started_at: attempt.started_at,
          submitted_at: attempt.submitted_at,
          review_started_at: attempt.review_started_at,
          reviewed_at: attempt.reviewed_at,
          reviewed_by: attempt.reviewed_by,
          score: attempt.score,
          earned_xp: attempt.earned_xp,
          admin_feedback: attempt.admin_feedback,
          time_spent_seconds: attempt.time_spent_seconds,
          is_passed: attempt.is_passed,
          xp_awarded: (attempt as any).xp_awarded ?? false,
          awarded_xp: (attempt as any).awarded_xp ?? 0,
          created_at: attempt.created_at,
          updated_at: attempt.updated_at,
        },
        tester: attempt.profiles as any,
        challenge: attempt.challenges as any,
        reports: reports || [],
        hiddenBugs: (hiddenBugs || []) as HiddenBugItem[],
        awardedBugIds,
      },
      error: null,
    }
  } catch (error) {
    console.error('getAdminAttemptReview unexpected error:', error)
    return { data: null, error: 'An unexpected error occurred.' }
  }
}

export interface ReportClassificationUpdate {
  id: string
  feedback?: string
  status: 'Pending' | 'Reviewed' | 'Rejected'
  adminClassification?: 'valid_bug' | 'duplicate' | 'not_a_bug' | 'needs_improvement'
  matchedHiddenBugId?: string | null
}

export interface SaveReviewInput {
  attemptId: string
  challengeId: string
  status: Extract<AttemptStatus, 'approved' | 'rejected'>
  adminFeedback: string
  isPassed: boolean
  reportUpdates: ReportClassificationUpdate[]
  foundHiddenBugIds?: string[]
}

export async function saveAdminAttemptReview(input: SaveReviewInput): Promise<DataResult<boolean>> {
  const { db } = await apiUser(true)
  const parsed = reportReviewSchema.safeParse(input)
  if (!parsed.success) return { data: null, error: 'Invalid review data.' }
  const review = parsed.data
  const found = review.foundHiddenBugIds ?? review.reportUpdates.flatMap(report => report.matchedHiddenBugId ? [report.matchedHiddenBugId] : [])
  const { data, error } = await db.rpc('curriculum_finalize_challenge_review', {
    p_attempt: review.attemptId, p_challenge: review.challengeId, p_status: review.status,
    p_feedback: review.adminFeedback, p_passed: review.isPassed, p_updates: review.reportUpdates, p_found: found,
  })
  if (error?.code === 'PGRST202') return { data: null, error: 'Report review migration required.' }
  if (error?.code === 'PT409') return { data: null, error: 'The review changed. Reload this attempt.' }
  if (error || !data) return { data: null, error: 'Failed to save the review.' }
  if (data.passed) {
    const progress = await completeChallengeAndUnlockNext(data.userId, review.challengeId, 0)
    if (progress.error) return { data: null, error: progress.error }
  }
  return { data: true, error: null }
}

/**
 * Marks an attempt as "reviewing" (admin has started reviewing it).
 */
export async function startAttemptReview(
  attemptId: string,
  challengeId: string,
): Promise<DataResult<boolean>> {
  await requireAdmin('en')
  try {
    const supabase = await createClient()
    const now = new Date().toISOString()

    const { error } = await supabase
      .from('challenge_attempts')
      .update({
        status: 'reviewing',
        review_started_at: now,
      })
      .eq('id', attemptId)
      .eq('challenge_id', challengeId)
      .eq('status', 'submitted')

    if (error) {
      return { data: null, error: 'Failed to start review.' }
    }

    return { data: true, error: null }
  } catch {
    return { data: null, error: 'An unexpected error occurred.' }
  }
}
