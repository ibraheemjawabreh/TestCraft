'use client'
import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Locale } from '@/i18n/config'

type Counts = { completed: number; total: number }
const Progress = createContext<{ counts: Counts | null; confirm: (counts: Counts) => void } | null>(null)

export function LessonProgress({ children }: { children: ReactNode }) {
  const [counts, confirm] = useState<Counts | null>(null)
  return <Progress.Provider value={{ counts, confirm }}>{children}</Progress.Provider>
}

export function useLessonProgress() { return useContext(Progress) }

export function CompletedBadge({ initial, children }: { initial: boolean; children: ReactNode }) {
  const saved = useLessonProgress()?.counts
  return initial || saved ? children : null
}

export function PathProgress({ initial, locale }: { initial: Counts; locale: Locale }) {
  const { completed, total } = useLessonProgress()?.counts ?? initial
  return <div className="space-y-2">
    <p className="text-sm text-muted-foreground" aria-live="polite">{locale === 'ar' ? 'تقدم المسار' : 'Path progress'}: {completed}/{total}</p>
    <progress aria-label={locale === 'ar' ? 'تقدم التعلم' : 'Learning progress'} className="w-full" max={Math.max(1,total)} value={completed} />
  </div>
}
