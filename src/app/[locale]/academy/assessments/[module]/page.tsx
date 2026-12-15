import {createClient} from '@/lib/supabase/server'
import Link from 'next/link'
import { z } from 'zod'
import { notFound } from 'next/navigation'
import { resolveLocale } from '@/lib/locale'
import { requireTester } from '@/lib/auth/require-tester'
import { assessmentCall, pageOffset, type Sheet } from '@/lib/assessments/data'
import { assessmentError, language } from '@/lib/assessments/copy'
import { publicTask } from '@/lib/assessments/model'
import { AttemptForm } from '@/components/assessments/attempt-form'
import { History } from '@/components/assessments/summary'

export default async function AssessmentPage({ params, searchParams }: {
  params: Promise<{ locale: string; module: string }>; searchParams: Promise<{ page?: string }>
}) {
  const { locale: raw, module } = await params
  const locale = resolveLocale(raw)
  const root = '/' + locale + '/academy/assessments'
  const { user } = await requireTester(locale, root + '/' + module)
  if (!z.guid().safeParse(module).success) notFound()
  const offset = pageOffset((await searchParams).page)
  const db=await createClient()
  const [{data,error},{data:generation}]=await Promise.all([
    assessmentCall<Sheet>(user.id,'load',module,{offset}),
    db.rpc('qa_draft_generation')
  ])
  const t = language(locale)
  return <div className="mx-auto max-w-3xl space-y-5">
    <Link href={root} className="text-sm text-primary underline" prefetch={false}>{t('My Assessments', 'تقييماتي')}</Link>
    {!data ? <p role="status">{assessmentError(error, locale)}</p> : <>
      <header className="academy-page-heading space-y-2 rounded-xl p-5">
        <p>{data.context.path[locale]} · {data.context.module[locale]}</p>
        <h1 className="font-heading text-2xl font-bold">{data.sheet.title[locale]}</h1>
        <p className="text-sm text-muted-foreground">{t('Published version', 'النسخة المنشورة')} {data.version}</p>
        <p>{data.sheet.tasks.length} {t('tasks. Work at your own pace. You can retry whenever you like.', 'مهام. اعمل على وتيرتك ويمكنك إعادة المحاولة متى شئت.')}</p>
      </header>
      <AttemptForm key={generation??user.id} locale={locale} module={module} version={data.version} tasks={data.sheet.tasks.map(publicTask)}
        storageKey={['testcraft-assessment', user.id, module, data.version, generation].filter(Boolean).join(':')} />
      <History rows={data.history} locale={locale} href={root + '/' + module} offset={offset} />
    </>}
  </div>
}

