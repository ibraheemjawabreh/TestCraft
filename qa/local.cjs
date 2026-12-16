// No connection strings or credentials accepted from the calling shell.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const db = 'supabase_db_testcraft-qa52'
const url = 'http://127.0.0.1:56321'
function sql(input) {
  return execFileSync(
    'docker',
    ['exec', '-i', db, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] },
  ).trim()
}
function settings() {
  const status = execFileSync(
    process.platform === 'win32' ? 'cmd.exe' : 'node_modules/.bin/supabase',
    [
      ...(process.platform === 'win32' ? ['/d', '/c', 'node_modules\\.bin\\supabase.cmd'] : []),
      'status',
      '--workdir',
      'qa',
      '-o',
      'env',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const vars = Object.fromEntries([...status.matchAll(/^(\w+)="([^"]*)"/gm)].map((m) => [m[1], m[2]]))
  if (vars.API_URL !== url || !vars.ANON_KEY || !vars.SERVICE_ROLE_KEY)
    throw Error('Start the dedicated QA project first')
  return { url, anon: vars.ANON_KEY, service: vars.SERVICE_ROLE_KEY }
}
module.exports = { sql, settings }
if (require.main === module) {
  const read = (f) =>
    fs
      .readFileSync(f, 'utf8')
      .replace(/^\uFEFF/, '')
      .replace(/\r/g, '')
  if (sql("select to_regclass('public.profiles') is not null") === 't')
    throw Error('QA already initialized. No existing data changed.')
  const migrations = fs
    .readdirSync('supabase/migrations')
    .filter((n) => Number(n.slice(0, 3)) >= 20 && n <= '20261215143000_qa_oauth_and_reasons.sql')
    .sort()
  const fixture = read('tests/fixtures/database.sql')
  const account = read('tests/fixtures/student-account.sql')
  const challenge = read('tests/fixtures/student-challenge-hub.sql')
  const script = [
    fixture.slice(fixture.indexOf('create type public.severity_level')),
    read('tests/fixtures/curriculum-deletion-progress.sql'),
    ...migrations.filter((n) => n < '20261214090000').map((n) => read('supabase/migrations/' + n)),
    read('tests/fixtures/student-perf.sql'),
    account.slice(0, account.indexOf('create table auth.users')),
    account.slice(
      account.indexOf('create function public.handle_new_user'),
      account.indexOf('create or replace function public.is_admin'),
    ),
    challenge.slice(0, challenge.indexOf('delete from public.challenge_attempts')),
    `alter table public.challenge_progress add column current_attempt_id uuid;
 alter table public.profiles add constraint qa_profile_identity foreign key(id) references auth.users(id) not valid;
 alter table public.profiles alter column role set default 'tester';`,
    ...migrations.filter((n) => n >= '20261214090000').map((n) => read('supabase/migrations/' + n)),
    "notify pgrst,'reload schema';",
  ]
    .join('\n')
    .replace(/^(begin|commit);\s*$/gim, '')
  try {
    sql('begin;\n' + script + '\ncommit;')
    console.log('Installed disposable TestCraft contracts in ' + db)
  } catch (e) {
    console.error(e.stderr?.slice(-900))
    process.exitCode = 1
  }
}
