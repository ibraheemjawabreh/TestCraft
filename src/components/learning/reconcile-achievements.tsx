'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { Locale } from '@/i18n/config'

export function ReconcileAchievements({ locale }: { locale: Locale }) {
  const [pending, start] = useTransition()
  const [message, setMessage] = useState('')
  const router = useRouter()
  const ar = locale === 'ar'
  return <div className="space-y-1">
    <button type="button" disabled={pending} className="min-h-11 rounded-lg border px-3 text-sm hover:bg-accent disabled:opacity-60" onClick={() => start(async () => {
      try {
        const response = await fetch('/api/academy/achievements', { method: 'POST' })
        if (!response.ok) throw Error()
        setMessage(ar ? 'تم التحقق من استحقاق إنجازاتك.' : 'Achievement eligibility checked.')
        router.refresh()
      } catch { setMessage(ar ? 'تعذّر التحقق. حاول مجددًا.' : 'Could not check achievements. Try again.') }
    })}>{pending ? (ar ? 'جارٍ التحقق…' : 'Checking…') : (ar ? 'تحقّق من إنجازاتي' : 'Check my achievements')}</button>
    <p role="status" className="text-xs text-muted-foreground">{message}</p>
  </div>
}
