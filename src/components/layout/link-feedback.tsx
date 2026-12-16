'use client'
import { useLinkStatus } from 'next/link'

// Pending state belongs to the clicked link and clears on cancellation as well as success.
export function LinkFeedback() {
  const { pending } = useLinkStatus()
  return pending ? <span aria-hidden="true" className="link-feedback" /> : null
}
