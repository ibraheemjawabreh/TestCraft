import 'server-only'
import type { createClient } from '@/lib/supabase/server'

export async function readActivities(db: Awaited<ReturnType<typeof createClient>>, lesson: string, userId: string) {
  const questions = await db.rpc('curriculum_get_activities', { p_lesson: lesson })
  if (questions.error) throw questions.error
  const activities = (questions.data ?? []).filter((q: { module_assessment?: boolean }) => !q.module_assessment)
  if (!activities.length) return { activities, attempts: [] }
  const attempts = await db.from('activity_attempts')
    .select('id,activity_id,status,score,feedback,review_feedback,created_at')
    .eq('user_id', userId).in('activity_id', activities.map((q: { id: string }) => q.id))
    .order('created_at', { ascending: false })
  if (attempts.error) throw attempts.error
  return { activities, attempts: attempts.data ?? [] }
}
