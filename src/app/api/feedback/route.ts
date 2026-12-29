import { z } from 'zod'
import { apiFailure, apiUser, checkOrigin, readRequestText } from '@/lib/auth/api-auth'
import { feedbackSubmissionSchema } from '@/lib/feedback/model'
import { sanitizeFeedbackContext } from '@/lib/feedback/sanitize'

export const runtime = 'nodejs'
const MAX_FEEDBACK_BYTES = 32 * 1024

const PUBLIC_FEEDBACK_COLUMNS =
  'id, category, subject, description, steps_to_reproduce, page_reference, status, public_response, public_responded_at, context, created_at, updated_at'

function reply(body: unknown, status: number) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(request: Request) {
  try {
    const { db, user } = await apiUser()
    const idParam = new URL(request.url).searchParams.get('id')
    if (idParam !== null) {
      const parsedId = z.uuid().safeParse(idParam)
      if (!parsedId.success) return reply({ error: 'invalid_id' }, 400)
      const { data, error } = await db
        .from('platform_feedback')
        .select(PUBLIC_FEEDBACK_COLUMNS)
        .eq('user_id', user.id)
        .eq('id', parsedId.data)
        .maybeSingle()

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') return reply({ error: 'setup_required' }, 503)
        throw error
      }
      if (!data) return reply({ error: 'not_found' }, 404)
      return reply({ item: data }, 200)
    }

    const { data, error } = await db
      .from('platform_feedback')
      .select(PUBLIC_FEEDBACK_COLUMNS)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') return reply({ error: 'setup_required' }, 503)
      throw error
    }
    return reply({ items: data ?? [] }, 200)
  } catch (error) {
    return apiFailure(error)
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request, { allowIncomingHost: true })
    const { db } = await apiUser()
    const raw = await readRequestText(request, MAX_FEEDBACK_BYTES)
    const parsed = feedbackSubmissionSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      return reply({ error: 'invalid_input', details: z.flattenError(parsed.error) }, 400)
    }

    const { request_id, category, subject, description, steps_to_reproduce, page_reference, context } = parsed.data
    const cleanContext = sanitizeFeedbackContext(context, request.headers.get('user-agent'))

    const { data, error } = await db.rpc('submit_platform_feedback', {
      p_request_id: request_id,
      p_category: category,
      p_subject: subject,
      p_description: description,
      p_steps: steps_to_reproduce ?? null,
      p_page_reference: page_reference ?? null,
      p_context: cleanContext,
    })

    if (error) {
      if (error.code === 'PGRST202' || error.code === '42P01') return reply({ error: 'setup_required' }, 503)
      throw error
    }

    const result = (data ?? {}) as {
      ok?: boolean
      error?: string
      id?: string
      status?: string
      created_at?: string
      deduplicated?: boolean
    }

    if (result.error === 'unauthorized') return reply({ error: 'unauthorized' }, 401)
    if (result.error === 'invalid_input') return reply({ error: 'invalid_input' }, 400)
    if (result.error === 'duplicate') return reply({ error: 'duplicate' }, 409)
    if (result.error === 'rate_limited') return reply({ error: 'rate_limited' }, 429)
    if (!result.ok) return reply({ error: 'unavailable' }, 503)

    return reply(
      {
        ok: true,
        id: result.id,
        status: result.status,
        created_at: result.created_at,
        deduplicated: Boolean(result.deduplicated),
      },
      201,
    )
  } catch (error) {
    return apiFailure(error)
  }
}
