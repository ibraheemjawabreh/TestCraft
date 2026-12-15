'use client'

import { useId, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export function HeaderSelect({ label, value, onChange, icon, options }: {
  label: string; value: string; onChange: (value: string) => void; icon: ReactNode
  options: { value: string; label: string; lang?: string }[]
}) {
  const triggerId = useId()
  const rtl = /[\u0600-\u06ff]/u.test(label)
  return <DropdownMenu dir={rtl ? 'rtl' : 'ltr'} modal={false}>
    <DropdownMenuTrigger asChild>
      <button id={'site-control-' + triggerId} type="button" aria-label={label}
        title={label + ': ' + (options.find(option => option.value === value)?.label ?? '')}
        className="site-control inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <span aria-hidden="true" className="inline-flex items-center gap-1">{icon}<ChevronDown className="size-3 shrink-0" /></span>
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12}
      className="z-[80] min-w-40 max-w-[calc(100vw-1.5rem)] rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl motion-reduce:!animate-none">
      <DropdownMenuRadioGroup value={value} onValueChange={onChange} aria-label={label}>
        {options.map(option => <DropdownMenuRadioItem key={option.value} value={option.value} lang={option.lang}
          className="min-h-11 cursor-pointer rounded-lg py-2 pe-4 ps-8 focus:bg-accent focus:text-accent-foreground">
          {option.label}
        </DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
}
