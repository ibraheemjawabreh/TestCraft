import { z } from 'zod'
import { apiFailure, apiUser, checkOrigin, readRequestText } from '@/lib/auth/api-auth'

export const runtime = 'nodejs'
const startSchema = z.strictObject({ challengeId: z.guid() })

export async function POST(request: Request) {
  try {
    checkOrigin(request, { allowIncomingHost: true })
    const { db } = await apiUser()
    const { challengeId } = startSchema.parse(JSON.parse(await readRequestText(request, 1000)))
    const { data, error } = await db.rpc('curriculum_start_challenge_attempt', { p_challenge: challengeId })
    if (error?.code === 'PGRST202') return Response.json({ error: 'setup_required' }, { status: 503 })
    if (error?.code === 'PT409') return Response.json({ error: 'attempt_closed' }, { status: 409 })
    if (error?.code === '42501') return Response.json({ error: 'challenge_unavailable' }, { status: 403 })
    if (error) throw error
    return Response.json({ data })
  } catch (error) {
    return apiFailure(error)
  }
}
