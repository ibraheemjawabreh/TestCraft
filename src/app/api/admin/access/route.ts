import { createClient as verificationClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { apiUser, ApiError, checkOrigin, readRequestText } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'

const input = z.union([
  z.strictObject({ action: z.enum(['promote', 'revoke', 'cancel', 'resend']), id: z.uuid() }),
  z.strictObject({ action: z.literal('invite'), email: z.email().max(254) }),
  z.strictObject({ action: z.literal('accept'), id: z.uuid(), token: z.string().min(20).max(512) }),
])
function response(error?: string, status = 409) {
  return Response.json(error ? { error } : { ok: true }, {
    status: error ? status : 200,
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
export async function POST(request: Request) {
  try {
    if (!request.headers.get('origin')) return response('forbidden', 403)
    checkOrigin(request, { allowIncomingHost: true })
    const parsed = input.safeParse(JSON.parse(await readRequestText(request, 2048)))
    if (!parsed.success) return response('invalid', 400)
    const body = parsed.data
    if (body.action === 'accept') {
      const auth = verificationClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      )
      const { data, error } = await auth.auth.verifyOtp({ type: 'invite', token_hash: body.token })
      if (error || !data.session || !data.user?.email_confirmed_at) return response('invalid', 403)
      const { data: result, error: failure } = await createServiceClient().rpc('admin_access', {
        p_actor: data.user.id,
        p_action: 'accept',
        p_body: { id: body.id },
      })
      if (failure || !result?.ok) return response('invalid', 403)
      const client = await createClient()
      const { error: sessionError } = await client.auth.setSession(data.session)
      if (sessionError) return response('signin', 401)
      return response()
    }
    const { user } = await apiUser(true)
    const service = createServiceClient()
    async function change(action: string, args: object) {
      const { data, error } = await service.rpc('admin_access', {
        p_actor: user.id,
        p_action: action,
        p_body: args,
      })
      if (error || !data) throw new Error('Unavailable')
      return data as { error?: string; id: string; email: string }
    }
    const send = body.action === 'invite' || body.action === 'resend'
    const base = process.env.ADMIN_INVITE_ORIGIN
    if (send) {
      const { data: access } = await service.rpc('admin_workspace', {
        p_actor: user.id,
        p_view: 'identity',
        p_body: {},
      })
      if (!access?.owner) return response('forbidden', 403)
    }
    if (send && (!base || !/^https:\/\//.test(base) || new URL(base).origin !== base))
      return response('configuration', 503)
    const result = await change(body.action, body)
    if (result.error) return response(result.error, result.error === 'forbidden' ? 403 : 409)
    if (send) {
      let recipient: string | undefined
      try {
        const { data, error } = await service.auth.admin.inviteUserByEmail(result.email, {
          redirectTo: base + '/en/admin-invitation?id=' + result.id,
        })
        if (!error) recipient = data.user?.id
      } catch {
        /* Do not log Auth responses containing identities or links. */
      }
      const saved = await change(recipient ? 'sent' : 'failed', { id: result.id, recipient })
      if (saved.error || !recipient) return response('delivery', 502)
    }
    return response()
  } catch (error) {
    if (error instanceof ApiError) return response('forbidden', error.status)
    if (error instanceof SyntaxError) return response('invalid', 400)
    return response('unavailable', 503)
  }
}
