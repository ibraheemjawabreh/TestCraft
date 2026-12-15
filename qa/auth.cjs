const { register, client, anon, randomUUID, url } = require('./register.cjs')
const { sql } = require('./local.cjs')
const assert = require('node:assert/strict')
async function main() {
  const email = 'qa-' + randomUUID() + '@example.test',
    password = randomUUID() + 'aA!',
    next = randomUUID() + 'Aa!'
  const { id, db } = await register(email, password)
  assert(!(await db.auth.signOut()).error)
  assert(!(await db.auth.getSession()).data.session)
  const duplicate = await db.auth.signUp({ email, password: next })
  assert(!duplicate.data.session)
  assert.equal(sql("select count(*) from auth.users where email='" + email + "'"), '1')
  const inbox = 'http://127.0.0.1:56324/api/v1/'
  const messages = async () => (await (await fetch(inbox + 'messages?limit=100')).json()).messages
  const seen = new Set((await messages()).map((m) => m.ID))
  await new Promise((r) => setTimeout(r, 1100))
  const result = await db.auth.resetPasswordForEmail(email)
  if (result.error) throw Error(result.error.message)
  let m
  for (let i = 0; i < 40 && !m; i++) {
    m = (await messages()).find((x) => !seen.has(x.ID) && x.To.some((t) => t.Address === email))
    if (!m) await new Promise((r) => setTimeout(r, 250))
  }
  assert(m)
  const body = await (await fetch(inbox + 'message/' + m.ID)).json()
  const link = new URL(body.HTML.match(/href="([^"]*\/verify\?[^"]+)"/)[1].replaceAll('&amp;', '&'))
  assert(link.origin === url && link.searchParams.get('type') === 'recovery')
  const response = await fetch(link, { redirect: 'manual' })
  const redirect = new URL(response.headers.get('location'))
  assert(redirect.origin === url)
  const params = new URLSearchParams(redirect.hash.slice(1))
  const auth = await db.auth.setSession({
    access_token: params.get('access_token'),
    refresh_token: params.get('refresh_token'),
  })
  assert(auth.data.user?.id === id)
  assert(!(await db.auth.updateUser({ password: next })).error)
  await db.auth.signOut()
  assert((await client(anon).auth.signInWithPassword({ email, password })).error)
  assert((await client(anon).auth.signInWithPassword({ email, password: next })).data.user?.id === id)
  console.log(
    'PASS logout, duplicate registration, Mailpit recovery, new password and old password rejection',
  )
}
main().catch((e) => {
  console.error(
    'Recovery failed',
    e.stack.split('\n').find((l) => l.includes('auth.cjs')),
  )
  process.exitCode = 1
})
