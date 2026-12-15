import { requireAdmin } from '@/lib/auth/require-admin'
import { resolveLocale } from '@/lib/locale'
import { identity } from '@/lib/admin/workspace'
import { accountIdentity } from '@/lib/auth/account-identity'
import { AccountAvatar } from '@/components/layout/account-avatar'
import Link from 'next/link'
export default async function Account({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale),
    ar = locale === 'ar'
  const { user, profile } = await requireAdmin(locale)
  const account = accountIdentity(user, profile, locale)
  const owner = (await identity(locale))?.owner
  return (
    <section className="panel mx-auto max-w-xl space-y-4">
      <h1>{ar ? 'حسابي' : 'My Account'}</h1>
      <AccountAvatar name={account.name} src={account.avatar} className="size-16" />
      <h2>{account.name}</h2>
      <bdi>{account.email}</bdi>
      <p>{owner ? (ar ? 'المالك' : 'Owner') : ar ? 'مدير' : 'Administrator'}</p>
      <Link href={'/' + locale + '/settings'} className="action">
        {ar ? 'إعدادات الحساب' : 'Account settings'}
      </Link>
    </section>
  )
}
