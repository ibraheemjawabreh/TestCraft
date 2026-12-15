'use client'
import { useParams, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
function Accept() {
  const ar = useParams().locale === 'ar'
  const id = useSearchParams().get('id')
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false)
  async function accept() {
    setBusy(true)
    try {
      const token = new URLSearchParams(location.hash.slice(1)).get('token_hash')
      if (token && id) {
        const res = await fetch('/api/admin/access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'accept', token, id }),
        })
        if (!res.ok && (await res.json()).error === 'signin') {
          location.replace(ar ? '/ar/forgot-password' : '/en/forgot-password')
          return
        }
        if (res.ok) {
          location.replace(ar ? '/ar/settings' : '/en/settings')
          return
        }
      }
    } catch {}
    setFailed(true)
    setBusy(false)
  }
  return (
    <main className="mx-auto mt-20 max-w-md space-y-5 rounded-2xl border bg-card p-6">
      <h1 className="text-2xl font-bold">{ar ? 'دعوة لإدارة TestCraft' : 'TestCraft administrator invitation'}</h1>
      <p>
        {ar
          ? 'ستُسجّل الدخول بالحساب المدعو. بعد القبول، عيّن كلمة مرور من الإعدادات.'
          : 'Accept to sign in as the invited administrator. Set a password in Settings afterwards.'}
      </p>
      <Button disabled={busy} onClick={accept}>
        {ar ? 'قبول الدعوة' : 'Accept invitation'}
      </Button>
      {failed && (
        <p role="alert">
          {ar
            ? 'تعذّر قبول الدعوة. اطلب رابطًا صالحًا من المالك.'
            : 'Could not accept. Ask the owner for a valid invitation.'}
        </p>
      )}
    </main>
  )
}
export default function Invitation() {
  return (
    <Suspense>
      <Accept />
    </Suspense>
  )
}
