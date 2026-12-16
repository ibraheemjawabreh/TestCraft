import 'server-only'
import { cache } from 'react'
import { createServiceClient } from '@/lib/supabase/service'
import { requireAdmin } from '@/lib/auth/require-admin'
import type { Locale } from '@/i18n/config'
import type { QueueRow, Localized, Attempt, Context } from '@/lib/assessments/data'

export type Query = Record<string, string | string[] | undefined>
export type PageProps = { params: Promise<{ locale: string }>; searchParams: Promise<Query> }
export type Unit = {
  id: string
  title_en: string
  title_ar: string
  live: boolean
  published: boolean
  version: number | null
  changed: boolean
  lessons: number
  drafts: number
  tasks: number
  title: Localized
}
export type Path = {
  id: string
  slug: string
  title_ar: string
  title_en: string
  is_active: boolean
  modules: Unit[]
}
export type Submission = Attempt & { context: Context; title: Localized; latest: boolean; best: number | null }
export type Person = {
  id: string
  username: string
  email: string | null
  role: 'admin' | 'owner' | 'tester'
  verified: boolean
  created_at: string
  lessons: number
  submitted: number
  pending: number
}
type Award = { user_id: string; username: string; name: string; name_ar: string; earned_at: string | null }
type Definition = {
  id: string
  name: string
  name_ar: string
  description: string
  description_ar: string
  archived: boolean
  earned: number
  rule: string
  target: number
  path_slug: string | null
}
type Views = {
  identity: { owner: boolean }
  dashboard: {
    paths: Path[]
    owner: boolean
    learners: number
    attempts: number
    participation: number
    participants: number
    assessed: number
    pending: number
    finalized: number
    invites: number | null
    recent: Submission[]
  }
  assessments: { paths: Path[] }
  reviews: { rows: (QueueRow & { pending: number; total: number })[] }
  users: { rows: Person[]; owner: boolean; awards?: Award[]; recent?: Submission[] }
  invitations: { rows: { id: string; email: string; status: string; expires_at: string }[] }
  achievements: { definitions: Definition[]; rows: Award[] }
}

export function filters(q: Query, keys: string[]) {
  const out: Record<string, string> = {}
  for (const key of [...keys, 'page']) {
    const value = q[key]
    if (
      typeof value === 'string' &&
      value.trim() &&
      (key !== 'id' || /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value))
    )
      out[key] = value.trim().slice(0, 160)
  }
  if (!/^\d{1,7}$/.test(out.page)) delete out.page
  return out
}
export async function workspace<K extends keyof Views>(
  locale: Locale,
  view: K,
  body: Record<string, string> = {},
): Promise<Views[K] | null> {
  const { user } = await requireAdmin(locale)
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return null
  const { data, error } = await createServiceClient().rpc('admin_workspace', {
    p_actor: user.id,
    p_view: view,
    p_body: body,
  })
  if (error || !data || data.error) return null
  return data as Views[K]
}
export const identity = cache((locale: Locale) => workspace(locale, 'identity'))
