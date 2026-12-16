'use server'
import { completeLessonAndSync } from '@/lib/academy/services/ProgressService'

export async function actionCompleteLesson(
  userId: string,
  lessonId: string,
) {
  // The service verifies userId against the authenticated session before any write.
  return completeLessonAndSync(userId, lessonId)
}

