import 'server-only'
import { readLearningSnapshot, type LearningSnapshot } from '@/lib/learning/data'

export type TesterProgressStats = LearningSnapshot
export async function getTesterProgress() {
  // The verified session is the only identity used by the database snapshot.
  return readLearningSnapshot()
}
