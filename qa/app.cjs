// Override inherited connection settings for both Next build and runtime.
const { spawnSync } = require('node:child_process')
const { url, anon, service } = require('./local.cjs').settings()
const mode = process.argv[2]
if (
  require('node:fs')
    .readdirSync('.test-output/qa-app')
    .some((n) => /^\.env(\.|$)/.test(n))
)
  throw Error('Unexpected environment file in QA copy. Inspect it before running.')
if (!['dev', 'build', 'start'].includes(mode)) throw Error('Choose dev, build or start')
const env = { ...process.env }
for (const key of Object.keys(env)) {
  if (/SUPABASE|DATABASE_URL|TESTCRAFT_QA_PASSWORD|NEXT_PUBLIC_.*URL|^NODE_ENV$/i.test(key)) delete env[key]
}
Object.assign(env, {
  TESTCRAFT_ISOLATED_QA: 'testcraft-qa52',
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
  SUPABASE_SERVICE_ROLE_KEY: service,
  NEXT_PUBLIC_SITE_URL: 'http://localhost:3210',
})
const args = [require.resolve('next/dist/bin/next'), mode, '.test-output/qa-app']
if (mode !== 'build') args.push('-p', '3210', '-H', '127.0.0.1')
const result = spawnSync(process.execPath, args, { env, stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
