import { canDesignateTestAccount, isolatedQA } from '@/lib/admin/isolated-qa'
import { z } from 'zod'
import { apiUser, ApiError, checkOrigin, readRequestText } from '@/lib/auth/api-auth'
import { createServiceClient } from '@/lib/supabase/service'

const target = { id: z.uuid(), operation: z.enum(['reset', 'delete']) }
const input = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('lookup'), email: z.email() }),
  z.strictObject({ action: z.literal('create'), password: z.string().min(12).max(100) }),
  z.strictObject({ action: z.literal('designate'), id: z.uuid(), email: z.email(), confirmation: z.string() }),
  z.strictObject({ action: z.literal('records'), id: z.uuid() }),
  z.strictObject({ ...target, action: z.literal('preview') }),
  z.strictObject({
    ...target,
    action: z.literal('execute'),
    ticket: z.uuid(),
    confirmation: z.string().max(320),
  }),
])
function reply(data: unknown, status: number) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
export async function POST(request: Request) {
  try {
    if (!request.headers.get('origin')) return reply({ error: 'forbidden' }, 403)
    checkOrigin(request, { allowIncomingHost: true })
    const { user } = await apiUser(true)
    const parsed = input.safeParse(JSON.parse(await readRequestText(request, 2048)))
    if (!parsed.success) return reply({ error: 'invalid' }, 400)
    const b = parsed.data
    const db = createServiceClient()
    if (b.action === 'lookup') {
      if (!isolatedQA()) return reply({ error: 'forbidden' }, 403)
      const result = await db.rpc('qa_accounts', {
        p_actor: user.id,
        p_action: 'lookup',
        p_confirmation: b.email,
      })
      return result.data?.id ? reply(result.data, 200) : reply({ error: 'protected' }, 403)
    }
    if (b.action === 'create' || b.action === 'designate') {
      if (b.action === 'create' ? !isolatedQA() : !canDesignateTestAccount()) return reply({error:'forbidden'},403)
      const check = await db.rpc('qa_accounts', { p_actor: user.id, p_action: 'list' })
      if (!check.data?.accounts || check.error) return reply({ error: 'forbidden' }, 403)
      let id: string
      if (b.action === 'create') {
        const email = 'qa-' + crypto.randomUUID() + '@example.test'
        const created = await db.auth.admin.createUser({ email, password: b.password, email_confirm: true })
        if (created.error || !created.data.user) return reply({ error: 'creation' }, 409)
        id = created.data.user.id
      } else {
        if(b.confirmation!=='TEST '+b.id) return reply({error:'invalid'},400)
        const eligible=await db.rpc('qa_accounts',{p_actor:user.id,p_action:'lookup',p_confirmation:b.email})
        if(eligible.error || eligible.data?.id!==b.id) return reply({error:'protected'},403)
        id=b.id
      }
      const result = await db.rpc('qa_accounts', {
        p_actor: user.id,
        p_action: b.action,
        p_target: id,
        p_confirmation: b.action === 'create' ? 'TEST ' + id : b.confirmation,
      })
      if (!result.data?.ok || result.error)
        return reply({ error: b.action === 'create' ? 'incomplete' : 'protected', id }, 409)
      return reply({ ok: true }, 200)
    }
    const { data, error } = await db.rpc('qa_accounts', {
      p_actor: user.id,
      p_target: b.id,
      p_action: b.action,
      p_operation: b.action === 'records' ? 'reset' : b.operation,
      ...(b.action === 'execute' ? { p_ticket: b.ticket, p_confirmation: b.confirmation } : {}),
    })
    if (error || !data) return reply({ error: 'unavailable' }, 503)
    if (data.reserved && b.action === 'execute' && b.operation === 'delete') {
      // Even a lost HTTP response can represent a committed Auth transaction.
      try {
        await db.auth.admin.deleteUser(b.id)
      } catch {
        /* reconcile against the committed audit */
      }
      const checked = await db.rpc('qa_accounts', {
        p_actor: user.id,
        p_action: 'verify',
        p_operation: 'delete',
        p_ticket: b.ticket,
        p_target: b.id,
      })
      if (checked.error || !checked.data) return reply({ error: 'unverified' }, 503)
      return reply(checked.data, checked.data.ok ? 200 : 409)
    }
    return reply(data, data.error ? (['protected', 'forbidden'].includes(data.error) ? 403 : 409) : 200)
  } catch (e) {
    return reply(
      { error: 'invalid' },
      e instanceof ApiError ? e.status : e instanceof SyntaxError ? 400 : 503,
    )
  }
}
