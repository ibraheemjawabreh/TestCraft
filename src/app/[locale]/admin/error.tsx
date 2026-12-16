'use client'
import { useParams } from 'next/navigation'
export default function AdminError({ reset }: { reset: () => void }) {
  const ar = useParams().locale === 'ar'
  return (
    <div className="panel" role="alert">
      <p>{ar ? 'تعذّر تحميل الصفحة.' : 'This page could not load.'}</p>
      <button className="action mt-4" onClick={reset}>
        {ar ? 'إعادة المحاولة' : 'Retry'}
      </button>
    </div>
  )
}
