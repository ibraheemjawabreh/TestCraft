import 'server-only'
import type { TesterAuthContext } from '@/lib/auth/require-tester'
import { readLearningSnapshot, type LearningSnapshot } from '@/lib/learning/data'

export type TesterProgressStats = LearningSnapshot
export async function getTesterProgress(_userId: string, _profile: TesterAuthContext['profile']) {
  // The verified session is the only identity used by the database snapshot.
  return readLearningSnapshot()
}
