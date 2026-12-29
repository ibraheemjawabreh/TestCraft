'use client'
import { usePathname } from 'next/navigation'
import { LinkFeedback } from '@/components/layout/link-feedback'
import Link from 'next/link'
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  ClipboardCheck,
  Award,
  Users,
  MessageSquareWarning,
  Archive,
  ExternalLink,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import type { Locale } from '@/i18n/config'
export function navigation(locale: Locale, pathname: string) {
  const ar = locale === 'ar',
    root = '/' + locale + '/admin'
  const routes = [
    ['', ar ? 'لوحة الإدارة' : 'Dashboard', LayoutDashboard, ar ? 'نظرة عامة' : 'Overview'],
    ['/curriculum', ar ? 'إدارة التعلّم' : 'Learning Management', BookOpen, ar ? 'الأكاديمية' : 'Academy'],
    ['/assessments', ar ? 'التقييمات' : 'Assessments', ClipboardList],
    ['/assessment-reviews', ar ? 'مراجعات التقييمات' : 'Assessment Reviews', ClipboardCheck],
    ['/achievements', ar ? 'الإنجازات' : 'Achievements', Award],
    ['/users', ar ? 'المستخدمون والصلاحيات' : 'Users & Access', Users, ar ? 'الإدارة' : 'Management'],
    ['/feedback', ar ? 'الملاحظات والبلاغات' : 'Feedback', MessageSquareWarning],
    ['/archive', ar ? 'الأرشيف' : 'Archive', Archive, ar ? 'المزيد' : 'More'],
  ] as const
  const key = pathname.slice(root.length + 1).split('/')[0]
  const current = pathname.startsWith(root + '/curriculum/assessments/')
    ? 'assessments'
    : key === 'lessons'
      ? 'curriculum'
      : ['reviews', 'challenges', 'reports', 'analytics', 'labs'].includes(key)
        ? 'archive'
        : key
  return routes.map(([path, title, icon, group]) => ({
    href: root + path,
    title,
    icon,
    group,
    active: path.slice(1) === current,
  }))
}
export function AdminSidebar({ locale, close }: { locale: Locale; close?: () => void }) {
  const links = navigation(locale, usePathname())
  return (
    <div className="flex h-full flex-col overflow-y-auto p-4">
      <div className="px-3 py-2" onClick={close}>
        <Logo locale={locale} href={'/' + locale + '/admin'} />
      </div>
      <nav className="my-2 flex-1 space-y-1">
        {links.map(({ href, title, icon: Icon, group, active }) => (
          <div key={href}>
            {group && (
              <p className="px-3 pb-2 pt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group}
              </p>
            )}
            <Link
              prefetch={false}
              onClick={close}
              aria-current={active ? 'page' : undefined}
              href={href}
              className={
                'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium ' +
                (active ? 'bg-primary/10 font-bold text-primary' : 'hover:bg-muted')
              }
            >
              <Icon size={18} />
              {title}<LinkFeedback />
            </Link>
          </div>
        ))}
      </nav>
      <Link
        className="flex items-center gap-3 border-t px-3 py-4 text-sm hover:text-primary"
        href={'/' + locale + '/website'}
        onClick={close}
      >
        <ExternalLink size={17} />
        {locale === 'ar' ? 'عرض الموقع' : 'View Website'}
      </Link>
    </div>
  )
}
