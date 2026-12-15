import { LoaderCircle } from 'lucide-react'
export default function Loading() {
  return (
    <div role="status" className="panel flex min-h-48 items-center justify-center">
      <LoaderCircle className="motion-safe:animate-spin" />
      <span className="sr-only">Loading · جارٍ التحميل</span>
    </div>
  )
}
