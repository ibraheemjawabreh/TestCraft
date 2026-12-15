import { z } from 'zod'
import { revalidateTag } from 'next/cache'
import { ApiError, apiFailure, apiUser, checkOrigin, readRequestText } from '@/lib/auth/api-auth'
import { answersSchema, draftSchema, editableDraftSchema, fixture } from '@/lib/assessments/model'
import { gradeTask } from '@/lib/assessments/grade'
import { assessmentCall, type AttemptId, type DatabaseReply, type Sheet } from '@/lib/assessments/data'

const id = z.guid()
const preview = z.strictObject({ action: z.literal('preview'), module: id, draft: draftSchema })
const save = z.strictObject({
  action: z.literal('save'), module: id, draft: editableDraftSchema, revision: z.number().int().nonnegative(),
  publish: z.boolean(), coverage: z.string().regex(/^[a-f0-9]{32}$/), token: z.string().max(32), approval: z.string().trim().max(1000),
})
const withdraw = z.strictObject({
  action: z.literal('withdraw'), module: id, revision: z.number().int().nonnegative(),
  version: z.number().int().positive(), reason: z.string().trim().min(1).max(1000),
})
const submit = z.strictObject({
  action: z.literal('submit'), module: id, version: z.number().int().positive(),
  request: id, answers: answersSchema,
})
const review = z.strictObject({
  action: z.literal('review'), attempt: id, task: id, revision: z.number().int().nonnegative(),
  points: z.number().int().min(0).max(100).nullable(), feedback: z.string().trim().min(1).max(4000),
})
const input = z.discriminatedUnion('action', [preview, save, withdraw, submit, review])

function reply<T>(result: DatabaseReply<T>) {
  if (!result.error) return Response.json(result.data, { headers: { 'Cache-Control': 'no-store' } })
  const status = ({
    'forbidden': 403, 'not-found': 404, 'setup-required': 503, 'service-config-required': 503, 'conflict': 409,
    'coverage-changed': 409, 'duplicates': 409, 'rate-limit': 429,
  } as Record<string, number>)[result.error] ?? 400
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (status === 429) headers.set('Retry-After', '60')
  return Response.json(result, { status, headers })
}

export async function POST(request: Request) {
  try {
    checkOrigin(request, { allowIncomingHost: true })
    const body = input.parse(JSON.parse(await readRequestText(request, 2_000_000)))
    const { user } = await apiUser(body.action !== 'submit')
    if (body.action === 'withdraw') {
      const result = await assessmentCall(user.id, 'withdraw', body.module, body)
      if (!result.error) revalidateTag('curriculum-public')
      return reply(result)
    }
    if (body.action === 'review') return reply(await assessmentCall(user.id, 'review', body.attempt, body))
    if (body.action === 'save' || body.action === 'preview') {
      if (body.action === 'save' && body.publish) draftSchema.parse(body.draft)
      const result = await assessmentCall(user.id, body.action, body.module, body)
      if (body.action === 'save' && body.publish && !result.error) revalidateTag('curriculum-public')
      return reply(result)
    }
    const sheet = await assessmentCall<Pick<Sheet, 'sheet' | 'version'>>(user.id, 'grading', body.module)
    if (sheet.error || sheet.data?.version !== body.version) {
      const existing = await assessmentCall<Partial<AttemptId>>(user.id, 'retry', body.module, body)
      if (existing.data?.id || existing.error) return reply(existing)
      return sheet.error ? reply(sheet) : reply({ error: 'conflict' })
    }
    const allowed = new Set(sheet.data.sheet.tasks.map(task => task.id))
    if (Object.keys(body.answers).some(task => !allowed.has(task))) throw new ApiError(400, 'unknown-task')
    const outcomes = sheet.data.sheet.tasks.map(task => gradeTask(task, body.answers[task.id]))
    return reply(await assessmentCall<AttemptId>(user.id, 'submit', body.module, { version: body.version, request: body.request, outcomes }))
  } catch (error) {
    return apiFailure(error)
  }
}

export async function GET(request: Request) {
  try {
    await apiUser()
    const id = z.string().max(240).parse(new URL(request.url).searchParams.get('product') ?? '')
    const result = fixture('api', id)
    return Response.json(result.body, { status: result.status, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return apiFailure(error)
  }
}

