import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Overview, Localized } from '@/lib/assessments/data'

export type Achievement = {
  id: string; key: string | null; name: Localized; description: Localized; rule: string | null
  legacy: boolean; value: number | null; target: number | null; earned: boolean; earned_at: string | null; eligible: boolean
}
export type LearningSnapshot = {
  total: number; completed: number; accessible: number; modules: number; completed_modules: number; completed_paths: number
  submissions: number; submitted_assessments: number; pending_reviews: number; best_score: number
  paths: { id: string; slug: string; title_en: string; title_ar: string; total: number; completed: number; modules: number; completed_modules: number }[]
  assessments: Overview[]; achievements: Achievement[]
  recent: { id: string; title: Localized; opened_at: string | null } | null
  next: { lesson_id: string | null; started: boolean }
}
// React's cache is scoped to this server request, never shared between learners.
export const readLearningSnapshot = cache(async (): Promise<{ data: LearningSnapshot | null; error: string | null }> => {
  try {
    const db = await createClient()
    const { data, error } = await db.rpc('curriculum_learner_snapshot')
    return error || !data ? { data: null, error: 'Learning progress unavailable' } : { data, error: null }
  } catch { return { data: null, error: 'Learning progress unavailable' } }
})
