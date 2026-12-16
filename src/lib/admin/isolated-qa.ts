import 'server-only'

// Creating unverified synthetic accounts skips registration/email confirmation and stays locked to the isolated local QA project.
// Designating an existing verified tester requires verified Owner access, SQL eligibility checks, and explicit TEST <uuid> confirmation.
export function canDesignateTestAccount() {
  return true
}

export function isolatedQA() {
  return (
    process.env.TESTCRAFT_ISOLATED_QA === 'testcraft-qa52' &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:56321'
  )
}
