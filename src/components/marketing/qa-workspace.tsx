import { CheckCircle2, CircleX, FileJson2, Terminal } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import s from './marketing.module.css'

export function QaWorkspace({ locale }: { locale: Locale }) {
  const ar = locale === 'ar'
  const rows = [
    ['01', 'POST /api/orders', '201 Created', true],
    ['02', 'JSON schema', ar ? 'البنية صالحة' : 'Schema valid', true],
    ['03', 'assert response.status', '500 ≠ 200', false],
    ['04', ar ? 'إعادة الفحص بعد الإصلاح' : 'Verify the correction', '200 OK', true],
  ] as const
  return <figure className={s.qaWorkspace} aria-label={ar ? 'رسم توضيحي لسير عمل اختبار البرمجيات' : 'Illustrative software testing workflow'}>
    <figcaption className={s.qaBar}><span><Terminal size={15} aria-hidden="true" />QA workspace</span><span>{ar ? 'محاكاة توضيحية' : 'Illustrative simulation'}</span></figcaption>
    <div className={s.qaIntro}><FileJson2 size={28} aria-hidden="true" /><div><strong>{ar ? 'من التوقّع إلى الدليل' : 'From expectation to evidence'}</strong>
      <p>{ar ? 'اطلب. افحص. وثّق. تحقّق.' : 'Request. Inspect. Document. Verify.'}</p></div></div>
    <ol className={s.qaRows}>{rows.map(([number, label, value, pass], index) => <li key={number} style={{ animationDelay: index * 0.25 + 's' }}>
      <span className={s.qaNumber} aria-hidden="true">{number}</span><span dir="auto">{label}</span>
      <span dir="ltr" className={pass ? s.pass : s.fail}>{pass ? <CheckCircle2 size={15} aria-hidden="true" /> : <CircleX size={15} aria-hidden="true" />}{value}</span>
    </li>)}</ol>
    <div className={s.qaReport}><span>{ar ? 'تقرير التحقّق' : 'Verification report'}</span><span>{ar ? 'خلل واحد اكتُشف وأُعيد فحصه' : 'One defect found and checked again'}</span>
      <div className={s.qaTrack} aria-hidden="true"><i /></div>
    </div>
    <p className={s.qaNote}>{ar ? 'عرض تعليمي توضيحي، وليس نتيجة اختبار فعلية أو بيانات طلاب.' : 'An educational illustration, not a live test result or student data.'}</p>
  </figure>
}
