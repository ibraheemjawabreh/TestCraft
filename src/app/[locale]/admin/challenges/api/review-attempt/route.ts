import { revalidatePath } from 'next/cache'
import { apiFailure, checkOrigin, readRequestText } from '@/lib/auth/api-auth'
import { saveAdminAttemptReview } from '@/lib/admin/attempt-review'
import { reportReviewSchema } from '@/lib/validations/report-review'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    checkOrigin(request, { allowIncomingHost: true })
    const parsed = reportReviewSchema.safeParse(JSON.parse(await readRequestText(request, 1000000)))
    if (!parsed.success) return Response.json({ error: 'Invalid input' }, { status: 400 })
    const result = await saveAdminAttemptReview(parsed.data)
    if (result.error) return Response.json({ error: result.error }, { status: 409 })
    revalidatePath('/', 'layout')
    return Response.json({ success: true })
  } catch (error) {
    return apiFailure(error)
  }
}
