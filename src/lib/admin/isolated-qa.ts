import 'server-only'

// The regular local dev server can point at the live project. Never infer isolation from localhost.
export function canDesignateTestAccount() {
  return isolatedQA() || process.env.NODE_ENV === 'development'
}

export function isolatedQA() {
  return (
    process.env.TESTCRAFT_ISOLATED_QA === 'testcraft-qa52' &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:56321'
  )
}
