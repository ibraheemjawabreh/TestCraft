'use client'
import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { Menu, ChevronRight } from 'lucide-react'
import { AdminSidebar, navigation } from './admin-sidebar'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { Locale } from '@/i18n/config'
export function AdminTopbar({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const title =
    navigation(locale, usePathname()).find((item) => item.active)?.title ??
    (locale === 'ar' ? 'حسابي' : 'My Account')
  const label = locale === 'ar' ? 'قائمة الإدارة' : 'Admin navigation'
  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b bg-card/95 px-3 backdrop-blur-md sm:px-6 xl:px-9">
      <div className="flex min-w-0 items-center gap-2">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            className="grid size-11 shrink-0 place-items-center rounded-xl border lg:hidden"
            aria-label={label}
          >
            <Menu size={20} />
          </DialogTrigger>
          <DialogContent
            aria-describedby={undefined}
            className="!top-0 !left-auto h-dvh w-[min(19rem,88vw)] translate-x-0 translate-y-0 bg-card p-0 sm:rounded-none ltr:!left-0 rtl:!right-0 rtl:[&>button]:!right-auto rtl:[&>button]:!left-3"
          >
            <DialogTitle className="sr-only">{label}</DialogTitle>
            <AdminSidebar locale={locale} close={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
        <span className="hidden text-sm text-muted-foreground lg:inline">
          {locale === 'ar' ? 'الإدارة' : 'Admin'}
        </span>
        <ChevronRight className="hidden size-4 text-muted-foreground lg:block rtl:rotate-180" />
        <span className="hidden truncate text-sm font-semibold sm:block">{title}</span>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">{children}</div>
    </header>
  )
}
