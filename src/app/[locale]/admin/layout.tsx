import { resolveLocale } from '@/lib/locale'
import { getDictionary } from '@/i18n/get-dictionary'
import { requireAdmin } from '@/lib/auth/require-admin'
import { accountIdentity } from '@/lib/auth/account-identity'
import { identity } from '@/lib/admin/workspace'
import { AdminSidebar } from '@/components/admin/admin-sidebar'
import { AdminTopbar } from '@/components/admin/admin-topbar'
import { AccountMenu } from '@/components/layout/account-menu'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { LanguageSwitcher } from '@/components/language/language-switcher'
export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = resolveLocale((await params).locale)
  const [{ user, profile }, dictionary, access] = await Promise.all([
    requireAdmin(locale),
    getDictionary(locale),
    identity(locale),
  ])
  const account = accountIdentity(user, profile, locale)
  const role = access?.owner ? (locale === 'ar' ? 'المالك' : 'Owner') : locale === 'ar' ? 'مدير' : 'Administrator'
  return (
    <div className="admin-shell min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 border-e bg-card lg:block">
        <AdminSidebar locale={locale} />
      </aside>
      <div className="min-w-0 lg:ms-64">
        <AdminTopbar locale={locale}>
          <LanguageSwitcher dictionary={{ language: dictionary.language }} locale={locale} />
          <ThemeToggle dictionary={{ theme: dictionary.theme }} />
          <AccountMenu locale={locale} admin account={account} adminRole={role} />
        </AdminTopbar>
        <main className="mx-auto max-w-[88rem] p-4 sm:p-6 xl:p-9">{children}</main>
      </div>
    </div>
  )
}
