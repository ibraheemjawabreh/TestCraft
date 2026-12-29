require('../scripts/register-ts.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { checkOrigin, apiFailure } = require('../src/lib/auth/api-auth.ts')
const { problems } = require('../scripts/check-production-env.cjs')

test('cookie mutations need same-origin evidence and reject conflicting metadata', () => {
  const check = headers => checkOrigin(new Request('https://app.example/test', {
    method: 'POST', headers: { cookie: 'session=fixture', ...headers },
  }))
  check({ origin: 'https://app.example' })
  check({ referer: 'https://app.example/form' })
  check({ 'sec-fetch-site': 'same-origin' })
  for (const headers of [{}, { origin: 'null' }, { referer: 'invalid' },
    { origin: 'https://other.example' }, { 'sec-fetch-site': 'same-site' },
    { 'sec-fetch-site': 'cross-site', origin: 'https://app.example' }]) {
    assert.throws(() => check(headers), error => error.status === 403)
  }
})

test('production errors omit database details', async t => {
  const original = process.env.NODE_ENV
  t.after(() => {
    if (original === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = original
  })
  t.mock.method(console, 'error', () => {})
  process.env.NODE_ENV = 'production'
  const response = apiFailure(Object.assign(new Error('private table'), {code:'PGRST205'}))
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {error:'Service temporarily unavailable.'})
})

test('production settings report only names and reject public server keys', () => {
  const env = { NEXT_PUBLIC_SITE_URL:'https://app.example', NEXT_PUBLIC_SUPABASE_URL:'https://db.example',
    SUPABASE_SERVICE_ROLE_KEY:'fixture-private', NEXT_PUBLIC_SUPABASE_ANON_KEY:'fixture-public' }
  assert.deepEqual(problems(env), [])
  assert.deepEqual(problems({...env, SUPABASE_SERVICE_ROLE_KEY:' '}), ['SUPABASE_SERVICE_ROLE_KEY'])
  assert.deepEqual(problems({...env, NEXT_PUBLIC_OTHER:'fixture-private'}), ['NEXT_PUBLIC_OTHER'])
  assert.deepEqual(problems({...env, NEXT_PUBLIC_SITE_URL:'http://app.example'}), ['NEXT_PUBLIC_SITE_URL'])
})
