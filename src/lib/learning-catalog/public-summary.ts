import 'server-only'
import { unstable_cache } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
const count = z.number().int().nonnegative()
const nullable = z.string().nullable()
const summary = z.object({
  paths: count, modules: count, lessons: count, assessments: count, tasks: count,
  catalog: z.array(z.object({ id: z.string(), slug: z.string(), title_en: nullable, title_ar: nullable,
    description_en: nullable, description_ar: nullable, module_count: count, lesson_count: count, assessment_count: count })),
})
export type PublicSummary = z.infer<typeof summary>
// Cache only the anonymous published projection. No request cookies or user progress.
const cachedPublicSummary = unstable_cache(async (): Promise<PublicSummary> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw Error('Public curriculum is not configured')
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const { data, error } = await db.rpc('curriculum_public_summary')
  const parsed = summary.safeParse(data)
  if (error || !parsed.success) throw Error('Public curriculum is unavailable')
  return parsed.data
}, ['published-learning-summary-v2'], { revalidate: 60, tags: ['curriculum-public'] })

export async function readPublicSummary(): Promise<PublicSummary | null> {
  // A failed query is not stored as a successful empty statistics response.
  try { return await cachedPublicSummary() } catch { return null }
}
