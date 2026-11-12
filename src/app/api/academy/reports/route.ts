import { z } from 'zod'
import { apiFailure, apiUser, checkOrigin, readRequestText } from '@/lib/auth/api-auth'
import { reportSubmissionSchema } from '@/lib/validations/bug-report'

export const runtime = 'nodejs'
const maxReportRequestBytes = 64 * 1024

export async function POST(request: Request) {
  try {
    checkOrigin(request, { allowIncomingHost: true })
    const { db } = await apiUser()
    const parsed = reportSubmissionSchema.safeParse(JSON.parse(await readRequestText(request, maxReportRequestBytes)))
    if (!parsed.success) return Response.json({ error: 'invalid_report', details: z.flattenError(parsed.error) }, { status: 400 })
    const { challengeId, attemptId, request_id, labTemplateId: _legacy, ...report } = parsed.data
    const { data, error } = await db.rpc('curriculum_submit_challenge_report', {
      p_challenge: challengeId, p_attempt: attemptId ?? null, p_request: request_id, p_report: report,
    })
    if (error?.code === 'PGRST202') return Response.json({ error: 'setup_required' }, { status: 503 })
    if (error?.code === '42501') return Response.json({ error: 'challenge_unavailable' }, { status: 403 })
    if (error?.code === 'PT409' || error?.code === '23505') return Response.json({ error: 'attempt_closed' }, { status: 409 })
    if (error?.code === '22023') return Response.json({ error: 'invalid_report' }, { status: 400 })
    if (error) throw error
    return Response.json({ id: data.id, attemptId: data.attemptId }, { status: 201 })
  } catch (error) {
    return apiFailure(error)
  }
}
