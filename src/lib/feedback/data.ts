import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import type {
  AdminFeedbackDetail,
  AdminFeedbackRow,
  AdminFeedbackSummary,
  UserFeedbackItem,
} from './model'

export async function readMyFeedback(userId: string, page = 0): Promise<{ data: UserFeedbackItem[] | null; error: string | null }> {
  try {
    const db = await createClient()
    const { data, error } = await db
      .from('platform_feedback')
      .select(
        'id, category, subject, description, steps_to_reproduce, page_reference, status, public_response, public_responded_at, context, created_at, updated_at',
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(page * 20, page * 20 + 20)

    if (error) {
      return { data: null, error: error.code === '42P01' || error.code === 'PGRST205' ? 'setup_required' : 'unavailable' }
    }
    return { data: (data ?? []) as unknown as UserFeedbackItem[], error: null }
  } catch {
    return { data: null, error: 'unavailable' }
  }
}

export async function readAdminFeedbackSummary(actorId: string): Promise<AdminFeedbackSummary | null> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return null
    const { data, error } = await createServiceClient().rpc('admin_feedback_workspace', {
      p_actor: actorId,
      p_action: 'summary',
      p_body: {},
    })
    if (error || !data || data.error) return null
    return data as AdminFeedbackSummary
  } catch {
    return null
  }
}

export async function readAdminFeedbackList(
  actorId: string,
  filters: Record<string, string>,
): Promise<{ summary: AdminFeedbackSummary; rows: AdminFeedbackRow[] } | null> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return null
    const { data, error } = await createServiceClient().rpc('admin_feedback_workspace', {
      p_actor: actorId,
      p_action: 'list',
      p_body: filters,
    })
    if (error || !data || data.error) return null
    return data as { summary: AdminFeedbackSummary; rows: AdminFeedbackRow[] }
  } catch {
    return null
  }
}

export async function readAdminFeedbackDetail(actorId: string, id: string): Promise<{
  data: AdminFeedbackDetail | null
  error: string | null
}> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return { data: null, error: 'unavailable' }
    const { data, error } = await createServiceClient().rpc('admin_feedback_workspace', {
      p_actor: actorId,
      p_action: 'detail',
      p_body: { id },
    })
    if (error) return { data: null, error: error.code === 'PGRST202' ? 'setup_required' : 'unavailable' }
    if (!data || data.error) return { data: null, error: data?.error || 'not_found' }
    return { data: data as AdminFeedbackDetail, error: null }
  } catch {
    return { data: null, error: 'unavailable' }
  }
}
