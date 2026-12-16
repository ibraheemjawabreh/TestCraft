import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/types/database.types'
import type { ChallengeFormValues } from '@/lib/validations/challenge'

type Challenge = Database['public']['Tables']['challenges']['Row']
type ChallengeDb = Awaited<ReturnType<typeof createClient>>

export async function readAdminChallenges(db: ChallengeDb, id?: string) {
  const result = await db.rpc('curriculum_admin_challenges', { p_id: id ?? null })
  if (result.error?.code !== 'PGRST202') return { data: result.data as Challenge[] | null, error: result.error }
  // The existing admin route guard and RLS still apply while the migration is pending.
  let query = db.from('challenges').select('*').order('title', { ascending: true })
  if (id) query = query.eq('id', id)
  const fallback = await query
  return { data: fallback.data as Challenge[] | null, error: fallback.error }
}

export type WorkflowType = 'legacy' | 'practical'
export type ChallengeStatus = 'draft' | 'published' | 'archived'

export interface ChallengeWithBugCount extends Challenge {
  hidden_bugs_count: number
  /** True if the challenge is missing critical data (module, config, etc.) */
  is_broken: boolean
}

interface DataResult<T> {
  data: T | null
  error: string | null
}

/**
 * Fetch all challenges with hidden bug counts.
 * Used on the admin challenges list page.
 */
export async function getAdminChallenges(): Promise<DataResult<ChallengeWithBugCount[]>> {
  const supabase = await createClient()

  const { data: challenges, error: challengesError } = await readAdminChallenges(supabase)

  if (challengesError || !challenges) {
    return { data: null, error: 'Failed to load challenges.' }
  }

  // Fetch hidden bug counts grouped by challenge_id
  const { data: bugs, error: bugsError } = await supabase
    .from('hidden_bugs')
    .select('challenge_id, is_active')

  if (bugsError) {
    return { data: null, error: 'Failed to load hidden bugs.' }
  }

  // Count total bugs and active bugs per challenge
  const bugCountMap = new Map<string, number>()
  const activeBugCountMap = new Map<string, number>()
  for (const bug of bugs) {
    if (bug.challenge_id) {
      bugCountMap.set(bug.challenge_id, (bugCountMap.get(bug.challenge_id) ?? 0) + 1)
      if (bug.is_active) {
        activeBugCountMap.set(bug.challenge_id, (activeBugCountMap.get(bug.challenge_id) ?? 0) + 1)
      }
    }
  }

  const challengesWithCounts: ChallengeWithBugCount[] = challenges.map((c) => {
    const wf = (c as unknown as { workflow_type?: string }).workflow_type ?? 'legacy'
    const activeBugs = activeBugCountMap.get(c.id) ?? 0

    // A challenge is "broken" when:
    // - it has no module_id
    // - if practical: no practical_app_key, or no active bugs
    const isBroken =
      !c.module_id ||
      (wf === 'practical' && (!c.practical_app_key || activeBugs === 0))

    return {
      ...c,
      hidden_bugs_count: bugCountMap.get(c.id) ?? 0,
      is_broken: isBroken,
    }
  })

  return { data: challengesWithCounts, error: null }
}

/**
 * Fetch a single challenge by ID.
 */
export async function getAdminChallengeById(id: string): Promise<DataResult<Challenge>> {
  const supabase = await createClient()

  const { data, error } = await readAdminChallenges(supabase, id)

  if (error || !data?.[0]) {
    return { data: null, error: 'Challenge not found.' }
  }

  return { data: data[0], error: null }
}

/**
 * Create a new challenge.
 */
export async function createChallenge(input: ChallengeFormValues): Promise<DataResult<Challenge>> {
  const supabase = await createClient()

  const { data: maxRow } = await supabase
    .from('challenges')
    .select('sort_order')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle()

  const sortOrder = ((maxRow?.sort_order ?? 0) as number) + 1

  const { data, error } = await supabase
    .from('challenges')
    .insert({
      title: input.title_en,
      title_en: input.title_en,
      title_ar: input.title_ar,
      description: input.description_en,
      description_en: input.description_en,
      description_ar: input.description_ar,
      scenario: input.scenario_en || null,
      scenario_en: input.scenario_en || null,
      scenario_ar: input.scenario_ar || null,
      instructions: input.instructions_en || null,
      instructions_en: input.instructions_en || null,
      instructions_ar: input.instructions_ar || null,
      lesson_id: input.lesson_id || null,
      module_id: input.module_id || null,
      lab_template_id: input.lab_template_id || null,
      challenge_type: input.challenge_type,
      lab_template: input.lab_template || null,
      difficulty: input.difficulty,
      base_xp_reward: input.base_xp_reward,
      is_required: input.is_required,
      is_active: input.is_active,
      status: input.is_active ? 'published' : 'draft',
      workflow_type: 'legacy',
      sort_order: sortOrder,
    })
    .select('id')
    .single()

  if (error) {
    console.error('Supabase Challenge Creation Error:', error)
    return { data: null, error: `Failed to create challenge: ${error.message || JSON.stringify(error)}` }
  }

  return getAdminChallengeById(data.id)
}

/**
 * Update an existing challenge.
 */
export async function updateChallenge(id: string, input: ChallengeFormValues): Promise<DataResult<Challenge>> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('challenges')
    .update({
      title: input.title_en,
      title_en: input.title_en,
      title_ar: input.title_ar,
      description: input.description_en,
      description_en: input.description_en,
      description_ar: input.description_ar,
      scenario: input.scenario_en || null,
      scenario_en: input.scenario_en || null,
      scenario_ar: input.scenario_ar || null,
      instructions: input.instructions_en || null,
      instructions_en: input.instructions_en || null,
      instructions_ar: input.instructions_ar || null,
      lesson_id: input.lesson_id || null,
      module_id: input.module_id || null,
      lab_template_id: input.lab_template_id || null,
      challenge_type: input.challenge_type,
      lab_template: input.lab_template || null,
      difficulty: input.difficulty,
      base_xp_reward: input.base_xp_reward,
      is_required: input.is_required,
      is_active: input.is_active,
    })
    .eq('id', id)
    .select('id')
    .single()

  if (error) {
    console.error('Supabase Challenge Update Error:', error)
    return { data: null, error: `Failed to update challenge: ${error.message || JSON.stringify(error)}` }
  }

  return getAdminChallengeById(data.id)
}

/**
 * Toggle the active status of a challenge.
 */
export async function toggleChallengeStatus(id: string, isActive: boolean): Promise<DataResult<Challenge>> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('challenges')
    .update({ is_active: isActive })
    .eq('id', id)
    .select('id')
    .single()

  if (error) {
    return { data: null, error: 'Failed to update challenge status.' }
  }

  return getAdminChallengeById(data.id)
}
