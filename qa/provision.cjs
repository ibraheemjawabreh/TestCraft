// Only a freshly registered and Mailpit-verified synthetic UUID can be designated here.
const { register, owner, randomUUID } = require('./register.cjs')
const { sql } = require('./local.cjs')
const assert = require('node:assert/strict')
async function main() {
  const password = process.env.TESTCRAFT_QA_PASSWORD
  delete process.env.TESTCRAFT_QA_PASSWORD
  if (!password || password.length < 12) throw Error('Choose a local password of at least 12 characters')
  if (process.argv[2] === 'owner') {
    await owner(password)
    console.log('Local owner ready: qa-owner@example.test')
    return
  }
  if (process.argv[2] !== 'learner') throw Error('Choose owner or learner')
  const { id } = await register('qa-' + randomUUID() + '@example.test', password)
  assert.match(id, /^[a-f0-9-]{36}$/)
  sql("select tc_admin.designate_synthetic('" + id + "','SYNTHETIC ONLY " + id + "')")
  console.log('Designated local learner', id)
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
