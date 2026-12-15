'use client'
import { useEffect } from 'react'
export function useLeaveGuard(dirty: boolean, locale: string) {
  useEffect(() => {
    if (!dirty) return
    function prompt(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    function follow(event: MouseEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) return
      const link = event.target instanceof Element && event.target.closest('a')
      if (
        link &&
        link.target !== '_blank' &&
        !link.download &&
        !confirm(locale === 'ar' ? 'مغادرة الصفحة دون حفظ التغييرات؟' : 'Leave without saving changes?')
      )
        event.preventDefault()
    }
    window.addEventListener('beforeunload', prompt)
    document.addEventListener('click', follow, true)
    return () => {
      window.removeEventListener('beforeunload', prompt)
      document.removeEventListener('click', follow, true)
    }
  }, [dirty, locale])
}
