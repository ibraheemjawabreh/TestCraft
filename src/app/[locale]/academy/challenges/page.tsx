import { redirect } from 'next/navigation'
import { resolveLocale } from '@/lib/locale'

export default async function LegacyChallenges({ params }: { params: Promise<{ locale: string }> }) {
  redirect('/' + resolveLocale((await params).locale) + '/academy/assessments')
}
