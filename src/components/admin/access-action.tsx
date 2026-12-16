'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog'
import { language } from '@/lib/assessments/copy'
import type { Locale } from '@/i18n/config'

export function AccessAction({
  locale,
  action,
  id,
  label,
}: {
  locale: Locale
  action: 'promote' | 'revoke' | 'invite' | 'cancel' | 'resend'
  id?: string
  label?: string
}) {
  const t = language(locale),
    router = useRouter()
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('')
  const title = {
    promote: t('Make admin', 'تعيين مدير'),
    revoke: t('Remove admin access', 'سحب صلاحية الإدارة'),
    invite: t('Invite administrator', 'دعوة مدير'),
    cancel: t('Revoke invitation', 'إلغاء الدعوة'),
    resend: t('Resend', 'إعادة الإرسال'),
  }[action]
  const sending = action === 'invite' || action === 'resend'
  const errors: Record<string, string> = {
    existing: t(
      'Account exists. Find this email in All users and promote the verified account.',
      'الحساب موجود. ابحث عن البريد في جميع المستخدمين ورقِّ الحساب بعد توثيقه.',
    ),
    configuration: t('Invitation email is not configured.', 'لم يُضبط إرسال الدعوات بعد.'),
    duplicate: t('An invitation is already open.', 'هناك دعوة سارية بالفعل.'),
    delivery: t(
      'Email request failed. Check the invitation status before retrying.',
      'تعذّر إرسال الطلب. راجع حالة الدعوة قبل إعادة المحاولة.',
    ),
    forbidden: t('Owner access required.', 'تحتاج إلى صلاحية المالك.'),
    conflict: t(
      'Access has changed. Refresh and check the account.',
      'تغيّرت الصلاحيات. حدّث الصفحة وراجع الحساب.',
    ),
  }
  async function run(form: FormData) {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/admin/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          action === 'invite' ? { action, email: String(form.get('email')).trim() } : { action, id },
        ),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) {
        router.refresh()
        setError(
          errors[data.error] ||
            t('Request failed. Check the record and retry.', 'تعذّر التنفيذ. راجع السجل وأعد المحاولة.'),
        )
        return
      }
      setSuccess(
        sending
          ? t('Request accepted by Auth. Delivery is unconfirmed.', 'قُبل طلب الإرسال ولم يتأكد وصول الرسالة.')
          : t('Change saved.', 'حُفظ التغيير.'),
      )
      setOpen(false)
      router.refresh()
    } catch {
      setError(t('Connection lost. Check status before retrying.', 'انقطع الاتصال. تحقّق من الحالة قبل المحاولة.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) {
            setOpen(v)
            setError('')
            setSuccess('')
          }
        }}
      >
        <DialogTrigger asChild>
          <Button variant={action === 'revoke' || action === 'cancel' ? 'outline' : 'default'}>{title}</Button>
        </DialogTrigger>
        <DialogContent className="w-[92vw] rounded-xl" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
          <DialogTitle className="px-6">{title}</DialogTitle>
          <DialogDescription className="break-words">
            {label && (
              <>
                <bdi>{label}</bdi>
                <br />
              </>
            )}
            {action === 'cancel'
              ? t('This invitation will no longer grant access.', 'لن تمنح هذه الدعوة صلاحية الإدارة.')
              : action === 'revoke'
                ? t(
                    'Admin → Student. Removes administration immediately. Learning history stays intact.',
                    'من مدير إلى طالب. تُسحب الصلاحية فورًا ويُحفظ سجل التعلّم.',
                  )
                : t(
                    'Admin access includes curriculum, private submissions and grading. Only the owner manages access.',
                    'تشمل صلاحية المدير إدارة المنهج وتسليمات الطلاب الخاصة والتصحيح. المالك وحده يدير الصلاحيات.',
                  )}
          </DialogDescription>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              void run(new FormData(e.currentTarget))
            }}
          >
            {action === 'invite' && (
              <label className="block text-sm">
                {t('Recipient email', 'بريد المدعو')}
                <Input name="email" type="email" dir="ltr" required maxLength={254} />
              </label>
            )}
            {error && (
              <p className="text-destructive" role="alert">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button disabled={busy}>{busy ? '…' : t('Confirm', 'تأكيد')}</Button>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={busy}>
                  {t('Cancel', 'تراجع')}
                </Button>
              </DialogClose>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {success && (
        <p role="status" className="hint">
          {success}
        </p>
      )}
    </div>
  )
}
