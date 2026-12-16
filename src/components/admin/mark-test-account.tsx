'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { language } from '@/lib/assessments/copy'
import { testDesignationReason } from '@/lib/admin/test-account-reasons'
import type { Locale } from '@/i18n/config'
import type { Synthetic } from './test-accounts'

export function MarkTestAccount({account,locale,isolated}:{account:Synthetic;locale:Locale;isolated:boolean}) {
  const t=language(locale),router=useRouter()
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[errorMsg,setErrorMsg]=useState('')
  const [typed,setTyped]=useState('')
  const phrase='TEST'
  const title=t('Mark as Test Account','تعيين كحساب اختبار')
  async function approve(){
    if(busy||typed!==phrase)return
    setBusy(true)
    setErrorMsg('')
    try{
      const response=await fetch('/api/admin/test-accounts',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'designate',id:account.id,email:account.email,confirmation:typed})})
      const body=await response.json().catch(()=>null)
      if(!response.ok||!body?.ok){
        setErrorMsg(
          body?.reason
            ? testDesignationReason(body.reason,locale)
            : t('Could not verify designation. Refresh and check the account before retrying.','تعذّر تأكيد التعيين. حدّث الصفحة وتحقّق من الحساب قبل المحاولة مجددًا.')
        )
        return
      }
      setOpen(false)
      router.push('/'+locale+'/admin/users?tab=test-accounts')
      router.refresh()
    }catch{
      setErrorMsg(t('Could not verify designation. Refresh and check the account before retrying.','تعذّر تأكيد التعيين. حدّث الصفحة وتحقّق من الحساب قبل المحاولة مجددًا.'))
    }
    finally{setBusy(false)}
  }
  return <>
    <Button variant="outline" onClick={()=>{setTyped('');setErrorMsg('');setOpen(true)}}>{title}</Button>
    <Dialog open={open} onOpenChange={v=>{if(!busy)setOpen(v)}}>
      <DialogContent className="w-[94vw] max-h-[90dvh] overflow-y-auto rounded-xl" dir={locale==='ar'?'rtl':'ltr'}>
        <DialogTitle className="px-6">{title}</DialogTitle>
        <DialogDescription className="break-all">
          <bdi>{account.name}</bdi> · <bdi>{account.email}</bdi>
          <span className="block text-xs mt-1"><bdi>{account.id}</bdi></span>
        </DialogDescription>
        {!isolated&&<strong className="text-destructive">{t('This account is in the live database.','هذا الحساب على قاعدة البيانات الحية.')}</strong>}
        <p className="text-sm">{t('Confirm this account is dedicated to testing. Marking it allows later progress resets and permanent deletion. Nothing is deleted now.','أكّد أن هذا الحساب مخصّص للاختبار. التعيين يتيح لاحقًا تصفير التقدّم والحذف النهائي. لن تُحذف أي بيانات الآن.')}</p>
        <label>{t('Type to approve','اكتب للموافقة')} <bdi className="block font-mono text-sm font-semibold">{phrase}</bdi>
          <Input dir="ltr" autoComplete="off" disabled={busy} value={typed} onChange={e=>setTyped(e.target.value)}/>
        </label>
        {errorMsg&&<p role="alert" className="text-destructive text-sm">{errorMsg}</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy||!!errorMsg||typed!==phrase} onClick={approve}>{t('Approve designation','تأكيد التعيين')}</Button>
          <Button variant="outline" disabled={busy} onClick={()=>setOpen(false)}>{t('Cancel','إلغاء')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>
}
