import { z } from 'zod'
import { apiFailure, apiUser, checkOrigin, readRequestText } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { adminFeedbackFilterSchema, adminFeedbackUpdateSchema } from '@/lib/feedback/model'

export const runtime = 'nodejs'
const MAX_ADMIN_FEEDBACK_BYTES = 24 * 1024

function reply(body: unknown, status: number) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(request: Request) {
  try {
    const { user } = await apiUser(true)
    const search = new URL(request.url).searchParams
    const db = createServiceClient()

    const id = search.get('id')
    if (id !== null) {
      const parsedId = z.uuid().safeParse(id)
      if (!parsedId.success) return reply({ error: 'invalid_id' }, 400)
      const { data, error } = await db.rpc('admin_feedback_workspace', {
        p_actor: user.id,
        p_action: 'detail',
        p_body: { id: parsedId.data },
      })
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42P01') return reply({ error: 'setup_required' }, 503)
        throw error
      }
      const res = (data ?? {}) as { error?: string }
      if (res.error === 'forbidden') return reply({ error: 'forbidden' }, 403)
      if (res.error === 'not_found') return reply({ error: 'not_found' }, 404)
      return reply(data, 200)
    }

    const rawFilters = Object.fromEntries(
      ['q', 'category', 'status', 'priority', 'date_from', 'date_to', 'page']
        .map((k) => [k, search.get(k) || undefined])
        .filter(([, v]) => v !== undefined),
    )
    const parsedFilters = adminFeedbackFilterSchema.safeParse(rawFilters)
    if (!parsedFilters.success) {
      return reply({ error: 'invalid_filters', details: z.flattenError(parsedFilters.error) }, 400)
    }

    const { data, error } = await db.rpc('admin_feedback_workspace', {
      p_actor: user.id,
      p_action: 'list',
      p_body: parsedFilters.data,
    })
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42P01') return reply({ error: 'setup_required' }, 503)
      throw error
    }
    const res = (data ?? {}) as { error?: string }
    if (res.error === 'forbidden') return reply({ error: 'forbidden' }, 403)
    if (res.error === 'invalid_date') return reply({ error: 'invalid_filters' }, 400)
    return reply(data, 200)
  } catch (error) {
    return apiFailure(error)
  }
}

export async function PATCH(request: Request) {
  try {
    checkOrigin(request, { allowIncomingHost: true })
    const { user } = await apiUser(true)
    const raw = await readRequestText(request, MAX_ADMIN_FEEDBACK_BYTES)
    const parsed = adminFeedbackUpdateSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      return reply({ error: 'invalid_input', details: z.flattenError(parsed.error) }, 400)
    }

    const db = createServiceClient()
    const { data, error } = await db.rpc('admin_feedback_workspace', {
      p_actor: user.id,
      p_action: 'update',
      p_body: parsed.data,
    })
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42P01') return reply({ error: 'setup_required' }, 503)
      throw error
    }
    const res = (data ?? {}) as { error?: string }
    if (res.error === 'forbidden') return reply({ error: 'forbidden' }, 403)
    if (res.error === 'not_found') return reply({ error: 'not_found' }, 404)
    if (res.error === 'invalid_input') return reply({ error: 'invalid_input' }, 400)
    return reply(data, 200)
  } catch (error) {
    return apiFailure(error)
  }
}
