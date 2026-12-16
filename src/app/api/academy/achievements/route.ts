import { apiFailure, apiUser, checkOrigin } from '@/lib/auth/api-auth'
export async function POST(request: Request) {
  try {
    checkOrigin(request, { allowIncomingHost: true })
    const { db } = await apiUser()
    const { data, error } = await db.rpc('curriculum_reconcile_achievements')
    if (error) throw error
    return Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return apiFailure(error) }
}
