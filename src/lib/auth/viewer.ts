import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

// A token subject is only a query hint. Never authorize or perform writes with it.
// The read runs under the caller's RLS and is discarded on any identity mismatch.
const readHint = cache(async () => {
  try {
    const db = await createClient()
    const { data } = await db.auth.getSession()
    const payload = data.session?.access_token.split('.')[1]
    if (!payload) return null
    const { sub } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof sub === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(sub) ? sub : null
  } catch { return null }
})

export async function readForViewer<T>(read: (id: string) => PromiseLike<T>) {
  const [viewer, early] = await Promise.all([
    getVerifiedViewer(),
    readHint().then(async id => id ? { id, value: await read(id) } : null),
  ])
  if (!viewer) return null
  return early?.id === viewer.user.id ? early.value : await read(viewer.user.id)
}

// Both functions memoize only within one React server render.
export const getVerifiedViewer = cache(async () => {
  try {
    const db = await createClient()
    const { data, error } = await db.auth.getUser()
    return !error && data.user ? { db, user: data.user } : null
  } catch {
    return null
  }
})

export const getViewerProfile = cache(async () => {
  const db = await createClient()
  const [viewer, result] = await Promise.all([
    getVerifiedViewer(),
    readForViewer(id => db.from('profiles').select('username,role,avatar_url,total_xp').eq('id', id).single()),
  ])
  if (!viewer) return null
  return { ...viewer, profile: result?.error ? null : result?.data ?? null }
})
