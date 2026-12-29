// Run in the target runtime environment. Never load a developer's .env as a fallback.
function problems(env) {
  const invalid = new Set()
  for (const key of ['NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_SUPABASE_URL']) {
    try {
      const url = new URL(env[key])
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
        invalid.add(key)
      }
    } catch { invalid.add(key) }
  }
  const service = env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const pub = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!service || service.startsWith('sb_publishable_')) invalid.add('SUPABASE_SERVICE_ROLE_KEY')
  if (!pub) invalid.add('NEXT_PUBLIC_SUPABASE_ANON_KEY')
  for (const [name, raw] of Object.entries(env)) {
    if (!name.startsWith('NEXT_PUBLIC_') || !raw?.trim()) continue
    if (raw.trim() === service || raw.trim().startsWith('sb_secret_') ||
        /SERVICE_ROLE|PRIVATE_KEY|SECRET_KEY|OPENAI_API_KEY/.test(name)) invalid.add(name)
  }
  return [...invalid]
}

if (require.main === module) {
  const invalid = problems(process.env)
  if (invalid.length) {
    console.error('Check production settings:', invalid.join(', '))
    process.exitCode = 1
  } else console.log('Required production settings present. Credentials were not tested.')
}
module.exports = { problems }
