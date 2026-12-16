import { z } from 'zod'

export const types = [
  'single', 'multiple', 'boolean', 'matching', 'ordering', 'blank', 'categorization',
  'mistake', 'scenario', 'bug_report', 'test_cases', 'analysis', 'short', 'web', 'api',
] as const
export type TaskType = typeof types[number]
export const written = new Set<TaskType>(['bug_report', 'test_cases', 'analysis', 'short'])
export const paired = new Set<TaskType>(['matching', 'categorization'])
export const choice = new Set<TaskType>(['single', 'multiple', 'mistake', 'scenario'])
const bilingual = (max: number) => z.strictObject({ en: z.string().trim().min(1).max(max), ar: z.string().trim().min(1).max(max) })
const optionalText = z.strictObject({ en: z.string().trim().max(3500), ar: z.string().trim().max(3500) })
const option = z.strictObject({ id: z.uuid(), text: bilingual(500) })
export const practicalCases = ['blank-email', 'valid-email', 'product-found', 'product-missing', 'invalid-product'] as const
export type PracticalCase = typeof practicalCases[number]
export const practical = z.enum(practicalCases)
const taskShape = z.strictObject({
  id: z.uuid(), kind: z.enum(types), prompt: bilingual(3500),
  explanation: optionalText, rubric: optionalText, points: z.number().int().min(1).max(100),
  objective: bilingual(300), skill: z.string().trim().min(1).max(100), scenario: z.string().trim().min(1).max(160),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']), tags: z.array(z.string().trim().min(1).max(40)).max(12),
  options: z.array(option).max(16), targets: z.array(option).max(16),
  correct: z.array(z.string().trim().min(1).max(300)).max(20),
  partial: z.boolean(), manual: z.boolean(), check: practical.nullable(),
})
export const taskSchema = taskShape.superRefine((task, ctx) => {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  const { kind, options, targets, correct, manual, rubric, explanation, check } = task
  const ids = options.map(option => option.id)
  const targetIds = targets.map(target => target.id)
  const unique = (values: string[]) => new Set(values).size === values.length
  if (!unique([...ids, ...targetIds])) issue('options', 'Option identifiers must be unique.')
  if (task.partial && kind !== 'multiple') issue('partial', 'Partial credit applies to multiple answers.')
  if (manual !== written.has(kind) && !(kind === 'web' && manual)) issue('manual', 'This task type does not support that grading mode.')
  if (manual && (!rubric.en || !rubric.ar)) issue('rubric', 'Provide a rubric in Arabic and English.')
  if (!manual && (!explanation.en || !explanation.ar)) issue('explanation', 'Provide an explanation in Arabic and English.')
  if (choice.has(kind) && (options.length < 2 || correct.length < 1 || !unique(correct) ||
      correct.some(id => !ids.includes(id)) || (kind !== 'multiple' && correct.length !== 1))) issue('correct', 'Configure valid correct choices.')
  if (kind === 'boolean' && (correct.length !== 1 || !['true', 'false'].includes(correct[0]))) issue('correct', 'Choose true or false.')
  if (kind === 'blank' && (!correct.length || correct.some(value => !normalizeAnswer(value)) || !unique(correct.map(normalizeAnswer)))) issue('correct', 'Provide distinct accepted answers.')
  if (kind === 'ordering' && (ids.length < 2 || correct.length !== ids.length || !unique(correct) || correct.some(id => !ids.includes(id)))) issue('correct', 'Set the complete correct sequence.')
  if (paired.has(kind) && (ids.length < 2 || targetIds.length < 2 || correct.length !== ids.length ||
      correct.some(id => !targetIds.includes(id)) || (kind === 'matching' && !unique(correct)))) issue('correct', 'Assign every item to a valid target.')
  if (kind === 'api' && !check?.includes('product')) issue('check', 'Choose an API verification case.')
  if (kind === 'web' && !manual && !['blank-email', 'valid-email'].includes(check ?? '')) issue('check', 'Choose a form verification case.')
  if (check && (manual || (kind !== 'web' && kind !== 'api'))) issue('check', 'This task does not use a practical verification rule.')
})
const distinctTasks = (tasks: { id: string }[]) => new Set(tasks.map(task => task.id)).size === tasks.length
export const bankSchema = z.array(taskSchema).max(40).refine(distinctTasks, 'Task identifiers must be unique.')
export const draftSchema = z.strictObject({ title: bilingual(200), tasks: bankSchema })
const draftText = (max: number) => z.strictObject({ en: z.string().trim().max(max), ar: z.string().trim().max(max) })
const draftOption = option.extend({ text: draftText(500) })
const draftTask = taskShape.extend({
  prompt: draftText(3500), objective: draftText(300),
  skill: z.string().trim().max(100), scenario: z.string().trim().max(160),
  options: z.array(draftOption).max(16), targets: z.array(draftOption).max(16),
  correct: z.array(z.string().trim().max(300)).max(20),
})
export const editableDraftSchema = z.strictObject({
  title: draftText(200), tasks: z.array(draftTask).max(40).refine(distinctTasks, 'Task identifiers must be unique.'),
})
export const importSchema = z.strictObject({ format: z.literal('testcraft-assessment-v1'), tasks: bankSchema.min(1) })
export const answerSchema = z.union([z.string().max(8000), z.array(z.string().max(300)).max(20),
  z.strictObject({ input: z.string().max(240), status: z.number().int().min(0).max(599), notes: z.string().max(8000) })])
export const answersSchema = z.record(z.uuid(), answerSchema).refine(a => Object.keys(a).length <= 40)
export type Answer = z.infer<typeof answerSchema>
export type Task = z.infer<typeof taskSchema>
export type Draft = z.infer<typeof draftSchema>
export type PublicTask = Omit<Task, 'correct' | 'check' | 'rubric' | 'explanation'>
export type ReviewState = 'graded' | 'pending' | 'unanswered'
export type Outcome = { task: string; answer: Answer | null; points: number | null; state: ReviewState; feedback?: string }
export function normalizeAnswer(value: string) {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ')
}
export function publicTask(task: Task): PublicTask {
  const { correct: _correct, check: _check, rubric: _rubric, explanation: _explanation, ...visible } = task
  const shuffled = <T extends { id: string }>(items: T[]) => [...items].sort((a, b) => a.id.localeCompare(b.id))
  if (task.kind === 'ordering') visible.options = shuffled(visible.options)
  if (paired.has(task.kind)) visible.targets = shuffled(visible.targets)
  return visible
}
export function fixture(kind: 'web' | 'api', input: string): { status: number; body: { [key: string]: string } } {
  if (kind === 'web') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(input.trim())
    ? { status: 201, body: { result: 'registered' } }
    : { status: 422, body: { error: 'invalid_email' } }
  if (!/^\d{1,8}$/u.test(input)) return { status: 400, body: { error: 'invalid_product_id' } }
  return input === '42' ? { status: 200, body: { id: '42', name: 'Test product' } }
    : { status: 404, body: { error: 'product_not_found' } }
}
export function practicalCase(kind: 'web' | 'api', input: string): PracticalCase | null {
  const { status } = fixture(kind, input)
  if (kind === 'web') return status === 201 ? 'valid-email' : !input.trim() ? 'blank-email' : null
  return status === 200 ? 'product-found' : status === 404 ? 'product-missing' : 'invalid-product'
}

