const { createClient } = require('@supabase/supabase-js')
const { randomUUID } = require('node:crypto')
const { settings, sql } = require('./local.cjs')
const assert = require('node:assert/strict')
const { url, anon, service } = settings()
const client = (key) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const admin = client(service)
const inbox = 'http://127.0.0.1:56324/api/v1/'
async function register(email, password = randomUUID() + 'aA!') {
  if (!/^qa-[a-z0-9-]+@example\.test$/.test(email)) throw Error('Synthetic mailbox required')
  const db = client(anon)
  const messages = async () => (await (await fetch(inbox + 'messages?limit=100')).json()).messages
  const seen = new Set((await messages()).map((m) => m.ID))
  const { data, error } = await db.auth.signUp({ email, password })
  if (error) throw Error('signup ' + error.message)
  assert(!data.session)
  assert(data.user?.id)
  let msg
  for (let i = 0; i < 30 && !msg; i++) {
    msg = (await messages()).find((m) => !seen.has(m.ID) && m.To.some((t) => t.Address === email))
    if (!msg) await new Promise((r) => setTimeout(r, 300))
  }
  assert(msg, 'Confirmation email missing')
  const mail = await (await fetch(inbox + 'message/' + msg.ID)).json()
  const link = new URL(mail.HTML.match(/href="([^"]*\/verify\?[^"]+)"/)[1].replaceAll('&amp;', '&'))
  assert.equal(link.origin, url)
  const verified = await fetch(link, { redirect: 'manual' })
  assert([302, 303].includes(verified.status))
  const auth = await db.auth.signInWithPassword({ email, password })
  assert(!auth.error && auth.data.user?.email_confirmed_at, 'Email verification failed')
  assert.equal(auth.data.user.id, data.user.id)
  console.log('Verified through local Mailpit', email)
  return { db, id: data.user.id, email, session: auth.data.session }
}
async function owner(password = randomUUID() + 'Aa!') {
  const email = 'qa-owner@example.test'
  const existing = sql("select id from auth.users where email='qa-owner@example.test'")
  let id = existing
  if (!id) {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw Error(error.message)
    id = data.user.id
    sql(`begin; update profiles set role='admin' where id='${id}';select tc_admin.bootstrap('${id}');commit;`)
  } else {
    assert.equal(sql("select count(*) from tc_admin.owners where id='" + id + "'"), '1')
    const { error } = await admin.auth.admin.updateUserById(id, { password })
    if (error) throw Error(error.message)
  }
  const { data, error } = await client(anon).auth.signInWithPassword({ email, password })
  if (error) throw Error(error.message)
  return { id, session: data.session }
}
module.exports = { register, owner, admin, client, anon, url, randomUUID }
if (require.main === module)
  register(process.argv[2] || 'qa-' + randomUUID() + '@example.test')
    .then(({ id }) => console.log('Synthetic UUID', id))
    .catch((e) => {
      console.error(e.message)
      process.exitCode = 1
    })
