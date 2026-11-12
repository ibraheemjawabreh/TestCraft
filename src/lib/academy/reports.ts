import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/types/database.types'
import type { ChallengeAttemptSummary } from './challenges'

type BugReport = Database['public']['Tables']['bug_reports']['Row']
type StatusRow = Pick<BugReport, 'id' | 'challenge_id' | 'attempt_id' | 'title' | 'status' | 'reported_severity' | 'created_at'>
export type ReportWithChallenge = StatusRow & { challenge_title: string | null }
export type ReportPreview = StatusRow & Pick<BugReport, 'actual_result' | 'admin_feedback' | 'reviewed_at'> & { admin_classification: string | null }
export type ReportDetail = ReportPreview & Pick<BugReport, 'steps_to_reproduce' | 'expected_result'> & {
  environment?: string
  evidence_url?: string | null
  challenge: { id: string; title: string; title_en: string | null; title_ar: string | null; is_active: boolean; status: string } | null
  attempt: ChallengeAttemptSummary | null
}

const summary = 'id,challenge_id,attempt_id,title,status,reported_severity,created_at'
const preview = `${summary},actual_result,admin_feedback,reviewed_at,admin_classification` as const
export const reportPageSize = 8
export function readReportPage(value: string | string[] | undefined) {
  return typeof value === 'string' && /^\d{1,6}$/.test(value) ? Math.max(1, Number(value)) : 1
}

export async function getTesterReports(userId: string) {
  const db = await createClient()
  const { data, error } = await db.from('bug_reports')
    .select(`${summary},challenges(title)` as const).eq('user_id', userId)
    .order('created_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false })
  const reports = (data ?? []).map(({ challenges, ...row }) => {
    const related = Array.isArray(challenges) ? challenges[0] : challenges as { title: string } | null
    return { ...row, challenge_title: related?.title ?? null }
  }) as ReportWithChallenge[]
  return { reports, error }
}

export async function getTesterReportsForChallenge(userId: string, challengeId: string, page: number) {
  const db = await createClient()
  const from = (page - 1) * reportPageSize
  const { data, error } = await db.from('bug_reports').select(preview)
    .eq('user_id', userId).eq('challenge_id', challengeId)
    .order('created_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false })
    .range(from, from + reportPageSize)
  const rows = data ?? []
  return { reports: rows.slice(0, reportPageSize) as ReportPreview[], more: rows.length > reportPageSize, error }
}

export async function getTesterReport(userId: string, reportId: string, challengeId?: string) {
  const db = await createClient()
  const fields = preview + ',steps_to_reproduce,expected_result,challenge:challenges(id,title,title_en,title_ar,is_active,status),attempt:challenge_attempts(id,status,admin_feedback,reviewed_at,earned_xp,is_passed)'
  const query = (columns: string) => {
    let read = db.from('bug_reports').select(columns).eq('id', reportId).eq('user_id', userId)
    if (challengeId) read = read.eq('challenge_id', challengeId)
    return read.maybeSingle()
  }
  const current = await query(fields + ',environment,evidence_url')
  // Reports written before the context migration remain readable on older schemas.
  const result = current.error?.code === '42703' || current.error?.code === 'PGRST204'
    ? await query(fields) : current
  return { data: result.data as unknown as ReportDetail | null, error: result.error }
}
